package main

import "testing"

// Without a second sign-in step and HTTPS, the server must not be reachable from
// other computers unless someone asks for that on purpose.
func TestServerStaysOnThisComputerUnlessAllowed(t *testing.T) {
	for _, addr := range []string{"127.0.0.1:8080", "localhost:8080", "[::1]:8080"} {
		if err := checkListenAddress(addr, false); err != nil {
			t.Errorf("%s refused: %v", addr, err)
		}
	}
	for _, addr := range []string{":8080", "0.0.0.0:8080", "[::]:8080", "192.168.1.20:8080", "example.com:8080", "nonsense"} {
		if checkListenAddress(addr, false) == nil {
			t.Errorf("%s accepted without permission", addr)
		}
	}
	if err := checkListenAddress("0.0.0.0:8080", true); err != nil {
		t.Errorf("explicit permission refused: %v", err)
	}
}
