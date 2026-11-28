// Package totp makes and checks the rotating codes shown by password apps (RFC 6238):
// Apple Passwords, Google Authenticator, 1Password, Microsoft Authenticator and others.
package totp

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha1" // the algorithm password apps support everywhere
	"crypto/subtle"
	"encoding/base32"
	"encoding/binary"
	"fmt"
	"net/url"
	"strings"
	"time"
)

const (
	period = 30
	digits = 6
)

// NewSecret is 160 random bits, the size the standard recommends.
func NewSecret() []byte {
	secret := make([]byte, 20)
	rand.Read(secret)
	return secret
}

// SetupKey is the secret as text, for typing into a password app.
func SetupKey(secret []byte) string {
	return base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(secret)
}

// SetupURI is the content of the QR code that password apps scan.
func SetupURI(issuer, account string, secret []byte) string {
	query := url.Values{"secret": {SetupKey(secret)}, "issuer": {issuer}, "algorithm": {"SHA1"},
		"digits": {fmt.Sprint(digits)}, "period": {fmt.Sprint(period)}}
	return "otpauth://totp/" + url.PathEscape(issuer) + ":" + url.PathEscape(account) + "?" +
		strings.ReplaceAll(query.Encode(), "+", "%20")
}

func codeForStep(secret []byte, step int64) string {
	mac := hmac.New(sha1.New, secret)
	mac.Write(binary.BigEndian.AppendUint64(nil, uint64(step)))
	sum := mac.Sum(nil)
	offset := sum[len(sum)-1] & 0x0f
	number := binary.BigEndian.Uint32(sum[offset:]) & 0x7fffffff
	return fmt.Sprintf("%0*d", digits, number%1_000_000)
}

// Code is the code a password app shows at the given moment.
func Code(secret []byte, at time.Time) string { return codeForStep(secret, at.Unix()/period) }

// Verify accepts the current code and one step either side, for small clock differences.
// A code from step lastStep or earlier is refused, so each code works only once.
// It returns the step that matched, which the caller must remember.
func Verify(secret []byte, code string, at time.Time, lastStep int64) (int64, bool) {
	now := at.Unix() / period
	for step := now - 1; step <= now+1; step++ {
		if step > lastStep && subtle.ConstantTimeCompare([]byte(code), []byte(codeForStep(secret, step))) == 1 {
			return step, true
		}
	}
	return 0, false
}
