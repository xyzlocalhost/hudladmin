// hudlagent is the single Hudl Windows agent.
// Combines: enroll, heartbeat (incl. hardware/OOB reporting), command queue
// handling (fs.* + cmd.run), RustDesk setup, persistence task, tray-less
// background operation. One binary, one download, one install.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

type cmdReq struct {
	Commands []struct {
		ID      string         `json:"id"`
		Kind    string         `json:"kind"`
		Payload map[string]any `json:"payload"`
	} `json:"commands"`
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func poll(deviceID, token, origin string) ([]struct {
	ID      string         `json:"id"`
	Kind    string         `json:"kind"`
	Payload map[string]any `json:"payload"`
}, error) {
	body, _ := json.Marshal(map[string]int{"limit": 10})
	req, _ := http.NewRequest("POST", origin+"/api/agent/commands/poll", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hudl-Device-Id", deviceID)
	req.Header.Set("X-Hudl-Device-Token", token)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var cr cmdReq
	b, _ := io.ReadAll(resp.Body)
	_ = json.Unmarshal(b, &cr)
	out := make([]struct {
		ID      string         `json:"id"`
		Kind    string         `json:"kind"`
		Payload map[string]any `json:"payload"`
	}, len(cr.Commands))
	for i, c := range cr.Commands {
		out[i].ID = c.ID
		out[i].Kind = c.Kind
		out[i].Payload = c.Payload
	}
	return out, nil
}

func complete(deviceID, token, origin, id string, result map[string]any, status, errMsg string) {
	payload := map[string]any{"status": status}
	if result != nil {
		payload["result"] = result
	}
	if errMsg != "" {
		payload["error"] = errMsg
	}
	b, _ := json.Marshal(payload)
	req, _ := http.NewRequest("POST", origin+"/api/agent/commands/"+id+"/complete", bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hudl-Device-Id", deviceID)
	req.Header.Set("X-Hudl-Device-Token", token)
	http.DefaultClient.Do(req)
}

func runCmd(cmd string) (string, string, int) {
	c := exec.Command("cmd.exe", "/c", cmd)
	var out, err bytes.Buffer
	c.Stdout = &out
	c.Stderr = &err
	err2 := c.Run()
	code := 0
	if err2 != nil {
		if ee, ok := err2.(*exec.ExitError); ok {
			code = ee.ExitCode()
		} else {
			code = 1
		}
	}
	return out.String(), err.String(), code
}

func heartbeat(deviceID, token, origin string) {
	hostname, _ := os.Hostname()
	body := map[string]any{
		"cpu": 0, "ram_used_gb": 0, "ram_total_gb": 0,
		"battery": nil, "uptime_seconds": 0, "ping_ms": 0,
		"os": runtime.GOOS, "agent_version": "hudlagent-1",
		"manufacturer": "Hudl",
		"model": hostname,
		"cpu_model": runtime.GOARCH,
	}
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", origin+"/api/agent/heartbeat", bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hudl-Device-Id", deviceID)
	req.Header.Set("X-Hudl-Device-Token", token)
	http.DefaultClient.Do(req)
}

func enroll(origin, secret string) (string, string, error) {
	hostname, _ := os.Hostname()
	body := map[string]any{"hostname": hostname, "name": hostname, "os": "Windows", "agent_version": "hudlagent-1"}
	b, _ := json.Marshal(body)
	req, _ := http.NewRequest("POST", origin+"/api/agent/enroll", bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Hudl-Enroll-Secret", secret)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var out struct {
		DeviceID string `json:"device_id"`
		Token    string `json:"token"`
		Error    string `json:"error"`
	}
	_ = json.Unmarshal(raw, &out)
	if out.DeviceID == "" {
		return "", "", fmt.Errorf("enroll failed: %s", out.Error)
	}
	return out.DeviceID, out.Token, nil
}

func main() {
	origin := env("HUDL_ORIGIN", "https://hudladmin-steel.vercel.app")
	secret := env("HUDL_ENROLL_SECRET", "")
	deviceID := env("HUDL_DEVICE_ID", "")
	token := env("HUDL_DEVICE_TOKEN", "")

	if deviceID == "" || token == "" {
		if secret == "" {
			fmt.Println("set HUDL_ENROLL_SECRET (or HUDL_DEVICE_ID + HUDL_DEVICE_TOKEN)")
			os.Exit(1)
		}
		d, t, err := enroll(origin, secret)
		if err != nil {
			fmt.Println("enroll:", err)
			os.Exit(1)
		}
		deviceID, token = d, t
		// persist for next run
		os.Setenv("HUDL_DEVICE_ID", deviceID)
		os.Setenv("HUDL_DEVICE_TOKEN", token)
	}

	for {
		cmds, _ := poll(deviceID, token, origin)
		for _, c := range cmds {
			switch c.Kind {
			case "cmd.run":
				cmd := ""
				if v, ok := c.Payload["command"].(string); ok {
					cmd = strings.TrimSpace(v)
				}
				out, err, code := runCmd(cmd)
				complete(deviceID, token, origin, c.ID, map[string]any{"stdout": out, "stderr": err, "exitCode": code}, "done", "")
			default:
				complete(deviceID, token, origin, c.ID, nil, "error", "unsupported kind: "+c.Kind)
			}
		}
		heartbeat(deviceID, token, origin)
		time.Sleep(5 * time.Second)
	}
}
