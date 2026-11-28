package totp

import (
	"testing"
	"time"
)

// The official test values from RFC 6238, appendix B (SHA-1). Password apps follow
// this standard; the apps show 6 digits, which are the last 6 of the RFC's 8.
var rfcSecret = []byte("12345678901234567890")

func TestMatchesTheStandardPasswordAppsUse(t *testing.T) {
	for unix, want := range map[int64]string{
		59: "287082", 1111111109: "081804", 1111111111: "050471", 1234567890: "005924", 2000000000: "279037",
	} {
		if got := Code(rfcSecret, time.Unix(unix, 0)); got != want {
			t.Errorf("Code at %d = %s, want %s", unix, got, want)
		}
	}
}

func TestAcceptsOneStepEitherSideOnly(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	for offset, want := range map[time.Duration]bool{
		-60 * time.Second: false, -30 * time.Second: true, 0: true, 30 * time.Second: true, 60 * time.Second: false,
	} {
		if _, ok := Verify(rfcSecret, Code(rfcSecret, now.Add(offset)), now, 0); ok != want {
			t.Errorf("code from %v: accepted=%v, want %v", offset, ok, want)
		}
	}
}

func TestACodeCannotBeUsedAgain(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	code := Code(rfcSecret, now)
	step, ok := Verify(rfcSecret, code, now, 0)
	if !ok {
		t.Fatal("a fresh code was refused")
	}
	if _, again := Verify(rfcSecret, code, now, step); again {
		t.Fatal("the same code was accepted twice")
	}
	// An older code is refused too, once a newer one has been used.
	if _, older := Verify(rfcSecret, Code(rfcSecret, now.Add(-30*time.Second)), now, step); older {
		t.Fatal("an older code was accepted after a newer one")
	}
}

func TestSetupLinkIsWhatPasswordAppsRead(t *testing.T) {
	got := SetupURI("MAS Attendance", "boss", rfcSecret)
	want := "otpauth://totp/MAS%20Attendance:boss?algorithm=SHA1&digits=6&issuer=MAS%20Attendance&period=30&secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
	if got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
}
