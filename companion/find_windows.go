//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

// leagueUxProcess finds LeagueClientUx.exe and returns its pid and full path.
func leagueUxProcess() (uint32, string) {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return 0, ""
	}
	defer windows.CloseHandle(snap)
	var e windows.ProcessEntry32
	e.Size = uint32(unsafe.Sizeof(e))
	for err = windows.Process32First(snap, &e); err == nil; err = windows.Process32Next(snap, &e) {
		if !strings.EqualFold(windows.UTF16ToString(e.ExeFile[:]), "LeagueClientUx.exe") {
			continue
		}
		h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, e.ProcessID)
		if err != nil {
			return e.ProcessID, ""
		}
		buf := make([]uint16, windows.MAX_PATH*2)
		n := uint32(len(buf))
		err = windows.QueryFullProcessImageName(h, 0, &buf[0], &n)
		windows.CloseHandle(h)
		if err != nil {
			return e.ProcessID, ""
		}
		return e.ProcessID, windows.UTF16ToString(buf[:n])
	}
	return 0, ""
}

var commonInstallDirs = []string{
	`C:\Riot Games\League of Legends`,
	`D:\Riot Games\League of Legends`,
	`C:\Program Files\Riot Games\League of Legends`,
	`C:\Program Files (x86)\Riot Games\League of Legends`,
}

// findLock returns the League client's port and password, or ok=false when the client is not open.
func findLock() (Lock, bool) {
	pid, exe := leagueUxProcess()
	if pid == 0 {
		return Lock{}, false
	}
	dirs := commonInstallDirs
	if exe != "" {
		dirs = append([]string{filepath.Dir(exe)}, dirs...)
	}
	for _, d := range dirs {
		if l, err := ReadLockfile(filepath.Join(d, "lockfile")); err == nil {
			return l, true
		}
	}
	// Last resort: the port and password are also on the client's command line.
	return commandLineLock(pid)
}

func commandLineLock(pid uint32) (Lock, bool) {
	ps := filepath.Join(os.Getenv("SystemRoot"), `System32\WindowsPowerShell\v1.0\powershell.exe`)
	cmd := exec.Command(ps, "-NoProfile", "-NonInteractive", "-Command",
		"(Get-CimInstance Win32_Process -Filter 'ProcessId="+itoa(pid)+"').CommandLine")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
	out, err := cmd.Output()
	if err != nil {
		return Lock{}, false
	}
	return ParseCommandLine(string(out))
}

func itoa(n uint32) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for n > 0 {
		b = append([]byte{byte('0' + n%10)}, b...)
		n /= 10
	}
	return string(b)
}
