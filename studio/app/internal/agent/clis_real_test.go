package agent

import (
	"context"
	"errors"
	"net/url"
	"os"
	"os/exec"
	"slices"
	"strings"
	"testing"
	"time"
)

// These start the real Codex, Copilot CLI and OpenCode, each with a fresh home
// and nobody signed in, and check that Studio and the program understand each
// other up to the sign-in, which is the person's step.
//
//	STUDIO_REAL_CLIS=1 go test ./internal/agent -run RealCLI -v
func realCLI(t *testing.T, name string) (string, []string) {
	t.Helper()
	if os.Getenv("STUDIO_REAL_CLIS") != "1" {
		t.Skip("set STUDIO_REAL_CLIS=1 to try the installed tools")
	}
	program, err := exec.LookPath(name)
	if err != nil {
		t.Skipf("%s is not installed", name)
	}
	home := t.TempDir()
	env := slices.DeleteFunc(os.Environ(), func(v string) bool {
		name := strings.ToUpper(v)
		for _, p := range []string{"HOME=", "XDG_", "CODEX_", "OPENAI", "GH_", "GITHUB_", "COPILOT", "OPENCODE", "ANTHROPIC", "CLAUDE"} {
			if strings.HasPrefix(name, p) {
				return true
			}
		}
		return false
	})
	return program, append(env, "HOME="+home, "XDG_CONFIG_HOME="+home+"/.config", "XDG_DATA_HOME="+home+"/.local/share", "CODEX_HOME="+home+"/.codex")
}

func TestRealCLICodexAsksForSignIn(t *testing.T) {
	program, env := realCLI(t, "codex")
	os.MkdirAll(env[len(env)-1][len("CODEX_HOME="):], 0o700)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	codex, err := StartCodex(ctx, CodexOptions{Program: program, Dir: t.TempDir(), Env: env, Version: "test", Emit: func(Event) {}})
	if err != nil {
		t.Fatal(err)
	}
	defer codex.Close()
	account, err := codex.Account(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if account.SignedIn {
		t.Fatalf("a fresh home should not be signed in: %+v", account)
	}
	page, _, err := codex.SignIn(ctx)
	if err != nil {
		t.Fatal(err)
	}
	u, _ := url.Parse(page)
	t.Logf("sign-in page host: %s", u.Host)
	if u.Scheme != "https" || !strings.HasSuffix(u.Host, "openai.com") {
		t.Fatalf("unexpected sign-in page %s", u.Host)
	}
}

func testRealACP(t *testing.T, name, program string, args, env []string) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	d, err := StartACP(ctx, ACPOptions{Name: name, Program: program, Args: args, Dir: t.TempDir(), Env: env, Version: "test", Emit: func(Event) {}})
	switch {
	case errors.Is(err, ErrSignIn):
		t.Logf("%s answered the handshake and asked for sign-in", name)
	case err != nil:
		t.Fatal(err)
	default:
		t.Logf("%s opened a session: %s", name, d.Conversation())
		d.Close()
	}
}

func TestRealCLICopilotOverACP(t *testing.T) {
	program, env := realCLI(t, "copilot")
	testRealACP(t, "GitHub Copilot", program, []string{"--acp", "--stdio"}, env)
}

func TestRealCLIOpenCodeOverACP(t *testing.T) {
	program, env := realCLI(t, "opencode")
	testRealACP(t, "OpenCode", program, []string{"acp"}, env)
}
