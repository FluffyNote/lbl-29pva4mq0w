package main

import "testing"

func TestPickUpdate(t *testing.T) {
	body := []byte(`[
	 {"tag_name":"v0.5.1","assets":[{"name":"site.zip","browser_download_url":"https://github.com/FluffyNote/lbl-29pva4mq0w/releases/download/v0.5.1/site.zip"}]},
	 {"tag_name":"companion-v0.10.0","draft":true,"assets":[{"name":"LeagueBuildLab.exe","browser_download_url":"https://github.com/FluffyNote/lbl-29pva4mq0w/releases/download/companion-v0.10.0/LeagueBuildLab.exe"}]},
	 {"tag_name":"companion-v0.3.0","assets":[{"name":"LeagueBuildLab.exe","browser_download_url":"https://github.com/FluffyNote/lbl-29pva4mq0w/releases/download/companion-v0.3.0/LeagueBuildLab.exe","digest":"sha256:abc"}]},
	 {"tag_name":"companion-v0.9.0","assets":[{"name":"LeagueBuildLab.exe","browser_download_url":"https://evil.example/LeagueBuildLab.exe"}]},
	 {"tag_name":"companion-v0.2.1","assets":[{"name":"LeagueBuildLab.exe","browser_download_url":"https://github.com/FluffyNote/lbl-29pva4mq0w/releases/download/companion-v0.2.1/LeagueBuildLab.exe"}]}]`)
	u, ok := PickUpdate(body, "0.2.0")
	if !ok || u.Version != "0.3.0" || u.SHA256 != "abc" {
		t.Fatalf("%+v %v", u, ok)
	}
	if _, ok := PickUpdate(body, "0.3.0"); ok {
		t.Fatal("already newest")
	}
	if _, ok := PickUpdate(body, "dev"); ok {
		t.Fatal("dev builds never update")
	}
	if _, ok := PickUpdate([]byte("not json"), "0.1.0"); ok {
		t.Fatal("bad json")
	}
	if !newer([3]int{0, 10, 0}, [3]int{0, 9, 9}) || newer([3]int{0, 2, 0}, [3]int{0, 2, 0}) {
		t.Fatal("compare")
	}
}
