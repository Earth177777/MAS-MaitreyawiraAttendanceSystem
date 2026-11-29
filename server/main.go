// Command server runs the Maitreyawira Attendance System API and serves the built web app.
// Webtinous · by Continous Group
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
	_ "time/tzdata" // time zones work the same on every computer, including Windows

	"mas/server/internal/httpapi"
	"mas/server/internal/store"
)

const usage = `usage:
  server serve
  server create-user -username NAME                       (whole admin; reads MAS_PASSWORD)
  server admin-key -username NAME -out FILE                (new manual admin password for a whole admin)
  server seed-demo -timezone Area/City -out FILE           (development data only)

settings (environment): MAS_DATABASE_URL (required), MAS_ADDR, MAS_WEB_DIR, MAS_ALLOW_REMOTE,
  MAS_SECURE_COOKIES=1 (when an HTTPS proxy is in front)`

func checkListenAddress(addr string, allowRemote bool) error {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return fmt.Errorf("listen address %q: %w", addr, err)
	}
	if allowRemote || host == "localhost" {
		return nil
	}
	if ip := net.ParseIP(host); ip != nil && ip.IsLoopback() {
		return nil
	}
	return fmt.Errorf("%s would accept other computers. This foundation has no second sign-in step or HTTPS yet; "+
		"set MAS_ALLOW_REMOTE=1 only on a private test network", addr)
}

func env(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, usage)
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1], os.Args[2:]); err != nil {
		log.Fatal(err)
	}
}

func run(ctx context.Context, command string, args []string) error {
	url := os.Getenv("MAS_DATABASE_URL")
	if url == "" {
		return errors.New("MAS_DATABASE_URL is not set")
	}
	st, err := store.Open(ctx, url)
	if err != nil {
		return fmt.Errorf("open database: %w", err)
	}
	defer st.Close()
	if err := st.Migrate(ctx); err != nil {
		return fmt.Errorf("update database: %w", err)
	}

	flags := flag.NewFlagSet(command, flag.ContinueOnError)
	switch command {
	case "serve":
		return serve(ctx, st)
	case "create-user":
		username := flags.String("username", "", "sign-in name")
		if err := flags.Parse(args); err != nil {
			return err
		}
		// The password comes from the environment so it does not appear in the process list.
		// Screen admins are made in the admin panel. Approvers are no longer used (D-046).
		master, err := httpapi.CreateUser(ctx, st, 12, httpapi.NewUser{Username: *username, Role: "admin",
			Password: os.Getenv("MAS_PASSWORD")})
		if err != nil {
			return err
		}
		fmt.Printf("Created whole admin %q.\n", *username)
		if master != "" {
			fmt.Println("Manual admin password (shown only once): " + master)
		}
		return nil
	case "admin-key":
		username := flags.String("username", "", "whole admin's sign-in name")
		out := flags.String("out", "", "file the new manual admin password is added to")
		if err := flags.Parse(args); err != nil {
			return err
		}
		// Open the file first, so a password is never replaced without a record of the new one.
		file, err := os.OpenFile(*out, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
		if err != nil {
			return fmt.Errorf("-out: %w", err)
		}
		defer file.Close()
		master, err := httpapi.NewMasterPassword(ctx, st, *username)
		if err != nil {
			return err
		}
		if _, err := fmt.Fprintf(file, "manual admin password (%s): %s\n", *username, master); err != nil {
			return err
		}
		fmt.Println("A new manual admin password was added to " + *out)
		return nil
	case "seed-demo":
		zone := flags.String("timezone", "", "time zone, such as Asia/Singapore")
		out := flags.String("out", "", "file that receives the generated sign-in details")
		if err := flags.Parse(args); err != nil {
			return err
		}
		return seedDemo(ctx, st, *zone, *out)
	default:
		return errors.New(usage)
	}
}

// serverOptions reads the web server's settings.
func serverOptions(getenv func(string) string) (httpapi.Options, error) {
	opts := httpapi.Options{WebDir: getenv("MAS_WEB_DIR")}
	if opts.WebDir == "" {
		opts.WebDir = "../web/dist"
	}
	switch getenv("MAS_SECURE_COOKIES") {
	case "", "0":
	case "1":
		opts.SecureCookies = true
	default:
		return opts, errors.New("MAS_SECURE_COOKIES must be 1 or 0")
	}
	return opts, nil
}

func serve(ctx context.Context, st *store.Store) error {
	addr := env("MAS_ADDR", "127.0.0.1:8080")
	if err := checkListenAddress(addr, os.Getenv("MAS_ALLOW_REMOTE") == "1"); err != nil {
		return err
	}
	opts, err := serverOptions(os.Getenv)
	if err != nil {
		return err
	}
	server := &http.Server{
		Addr:              addr,
		Handler:           httpapi.New(st, opts),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	go func() {
		<-ctx.Done()
		closing, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		server.Shutdown(closing)
	}()
	log.Printf("Maitreyawira Attendance System is listening on http://%s", addr)
	if err := server.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}

func random(bytes int) string {
	raw := make([]byte, bytes)
	rand.Read(raw)
	return base64.RawURLEncoding.EncodeToString(raw)
}

// seedDemo fills an empty database with made-up people and new random sign-in details.
func seedDemo(ctx context.Context, st *store.Store, zone, out string) error {
	if _, err := time.LoadLocation(zone); err != nil || zone == "" || zone == "Local" {
		return errors.New("-timezone: give a named time zone, such as Asia/Singapore")
	}
	if out == "" {
		return errors.New("-out is required")
	}
	groups, err := st.Groups(ctx)
	if err != nil {
		return err
	}
	first := groups[0]
	if len(groups) > 1 || first.People > 0 {
		return errors.New("the database already has data; sample data is only added to an empty one")
	}
	adminPassword := random(18)

	if err := st.SaveTimezone(ctx, zone); err != nil {
		return err
	}
	master, err := httpapi.CreateUser(ctx, st, 12, httpapi.NewUser{Username: "admin", Role: "admin", Password: adminPassword})
	if err != nil {
		return err
	}
	// Write the sign-in details at once: the manual admin password exists nowhere else.
	lines := []string{
		"DEVELOPMENT ONLY. Generated sign-in details for sample data. Do not share or commit.",
		"admin username: admin", "admin password: " + adminPassword, "manual admin password (admin): " + master,
		"sample card codes: 1000001 to 1000010",
	}
	if err := os.WriteFile(out, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		return err
	}
	for i := 1; i <= 10; i++ {
		person := store.Staff{GroupID: first.ID, Code: fmt.Sprintf("S-%03d", i), Name: fmt.Sprintf("Sample Person %03d", i),
			Class: []string{"Class A", "Class B"}[i%2], CardCode: fmt.Sprintf("%d", 1000000+i)}
		if _, err := st.CreateStaff(ctx, person); err != nil {
			return err
		}
	}
	fmt.Println("Added sample data. Sign-in details are in " + out)
	return nil
}
