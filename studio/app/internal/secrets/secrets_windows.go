package secrets

import (
	"errors"
	"unsafe"

	"golang.org/x/sys/windows"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/lang"
)

var (
	advapi32   = windows.NewLazySystemDLL("advapi32.dll")
	credRead   = advapi32.NewProc("CredReadW")
	credWrite  = advapi32.NewProc("CredWriteW")
	credDelete = advapi32.NewProc("CredDeleteW")
	credFree   = advapi32.NewProc("CredFree")
)

const (
	generic      = 1 // CRED_TYPE_GENERIC
	localMachine = 2 // CRED_PERSIST_LOCAL_MACHINE: this user, on this computer only
	maxSecret    = 5 * 512
)

// credential is Windows' CREDENTIALW.
type credential struct {
	flags          uint32
	kind           uint32
	targetName     *uint16
	comment        *uint16
	lastWritten    windows.Filetime
	blobSize       uint32
	blob           *byte
	persist        uint32
	attributeCount uint32
	attributes     uintptr
	targetAlias    *uint16
	userName       *uint16
}

type system struct{}

func (system) Get(name string) (string, error) {
	target, err := windows.UTF16PtrFromString(prefix + name)
	if err != nil {
		return "", err
	}
	var found *credential
	if ok, _, err := credRead.Call(uintptr(unsafe.Pointer(target)), generic, 0, uintptr(unsafe.Pointer(&found))); ok == 0 {
		return "", problem(err)
	}
	defer credFree.Call(uintptr(unsafe.Pointer(found)))
	return string(unsafe.Slice(found.blob, found.blobSize)), nil
}

func (system) Set(name, value string) error {
	if value == "" || len(value) > maxSecret {
		return errors.New(lang.T("المفتاح فاضي أو طويل جدًا", "The key is empty or too long"))
	}
	target, err := windows.UTF16PtrFromString(prefix + name)
	if err != nil {
		return err
	}
	user, err := windows.UTF16PtrFromString("Doyen Studio")
	if err != nil {
		return err
	}
	blob := []byte(value)
	entry := credential{kind: generic, targetName: target, blobSize: uint32(len(blob)), blob: &blob[0], persist: localMachine, userName: user}
	if ok, _, err := credWrite.Call(uintptr(unsafe.Pointer(&entry)), 0); ok == 0 {
		return problem(err)
	}
	return nil
}

func (system) Delete(name string) error {
	target, err := windows.UTF16PtrFromString(prefix + name)
	if err != nil {
		return err
	}
	if ok, _, err := credDelete.Call(uintptr(unsafe.Pointer(target)), generic, 0); ok == 0 {
		return problem(err)
	}
	return nil
}

func problem(err error) error {
	if errors.Is(err, windows.ERROR_NOT_FOUND) {
		return ErrNotFound
	}
	return err
}
