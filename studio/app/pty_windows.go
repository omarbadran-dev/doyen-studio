//go:build windows

package main

import (
	"os"
	"strings"
	"sync"
	"unicode/utf16"
	"unsafe"

	"golang.org/x/sys/windows"
)

// conPTY is a program running in a Windows pseudo console: a real terminal, so
// the program behaves exactly as it does in its own window.
type conPTY struct {
	console windows.Handle
	process windows.Handle
	input   *os.File
	output  *os.File

	mu     sync.Mutex
	closed bool // the console handle must not be used after it is closed
}

func startPTY(program string, args []string, dir string, env []string, cols, rows int) (terminalProcess, error) {
	line := commandLine(program)
	for _, arg := range args {
		line += " " + arg
	}
	var inRead, inWrite, outRead, outWrite windows.Handle
	if err := windows.CreatePipe(&inRead, &inWrite, nil, 0); err != nil {
		return nil, err
	}
	if err := windows.CreatePipe(&outRead, &outWrite, nil, 0); err != nil {
		windows.CloseHandle(inRead)
		windows.CloseHandle(inWrite)
		return nil, err
	}
	var console windows.Handle
	err := windows.CreatePseudoConsole(consoleSize(cols, rows), inRead, outWrite, 0, &console)
	// The pseudo console keeps its own copies of these two ends.
	windows.CloseHandle(inRead)
	windows.CloseHandle(outWrite)
	if err != nil {
		windows.CloseHandle(inWrite)
		windows.CloseHandle(outRead)
		return nil, err
	}
	pty := &conPTY{
		console: console,
		input:   os.NewFile(uintptr(inWrite), "pty-input"),
		output:  os.NewFile(uintptr(outRead), "pty-output"),
	}
	if err := pty.run(line, dir, env); err != nil {
		pty.Close()
		pty.output.Close()
		return nil, err
	}
	return pty, nil
}

func (p *conPTY) run(commandLine, dir string, env []string) error {
	attributes, err := windows.NewProcThreadAttributeList(1)
	if err != nil {
		return err
	}
	defer attributes.Delete()
	// The attribute's value is the console handle itself, not a pointer to it.
	value := *(*unsafe.Pointer)(unsafe.Pointer(&p.console))
	if err := attributes.Update(windows.PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE, value, unsafe.Sizeof(p.console)); err != nil {
		return err
	}

	startup := &windows.StartupInfoEx{ProcThreadAttributeList: attributes.List()}
	startup.Cb = uint32(unsafe.Sizeof(*startup))
	// Without this a child can pick up our own redirected output instead of the pseudo console.
	startup.Flags = windows.STARTF_USESTDHANDLES

	command, err := windows.UTF16PtrFromString(commandLine)
	if err != nil {
		return err
	}
	folder, err := windows.UTF16PtrFromString(dir)
	if err != nil {
		return err
	}
	block := utf16.Encode([]rune(strings.Join(env, "\x00") + "\x00\x00"))

	var info windows.ProcessInformation
	err = windows.CreateProcess(nil, command, nil, nil, false,
		windows.EXTENDED_STARTUPINFO_PRESENT|windows.CREATE_UNICODE_ENVIRONMENT,
		&block[0], folder, &startup.StartupInfo, &info)
	if err != nil {
		return err
	}
	windows.CloseHandle(info.Thread)
	p.process = info.Process
	return nil
}

// shellSpec is the plain shell: PowerShell on Windows.
func shellSpec() toolSpec {
	return toolSpec{id: "shell", name: "PowerShell", program: "powershell", args: []string{"-NoLogo"}}
}

func consoleSize(cols, rows int) windows.Coord {
	return windows.Coord{X: int16(cols), Y: int16(rows)}
}

// Read returns what the program prints. It fails once the console is closed and
// everything has been read.
func (p *conPTY) Read(b []byte) (int, error) {
	n, err := p.output.Read(b)
	if err != nil {
		p.output.Close()
	}
	return n, err
}

func (p *conPTY) Write(b []byte) (int, error) { return p.input.Write(b) }

func (p *conPTY) Resize(cols, rows int) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed {
		return nil
	}
	return windows.ResizePseudoConsole(p.console, consoleSize(cols, rows))
}

// Wait blocks until the program ends and returns its exit code. Call it once.
func (p *conPTY) Wait() int {
	windows.WaitForSingleObject(p.process, windows.INFINITE)
	var code uint32
	windows.GetExitCodeProcess(p.process, &code)
	windows.CloseHandle(p.process)
	return int(code)
}

// Close ends the program together with its console. Safe to call twice.
func (p *conPTY) Close() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.closed {
		p.closed = true
		windows.ClosePseudoConsole(p.console)
		p.input.Close()
	}
	return nil
}
