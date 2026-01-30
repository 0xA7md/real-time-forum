package server

import (
	"log"
	"net/http"
	"os"
	"strings"

	"real-time-forum/api"
)

func spaHandler(w http.ResponseWriter, r *http.Request) {
	// Serve index.html for any non-API, non-static route
	http.ServeFile(w, r, "index.html")
}

func Server() {
	// Serve static files (including style.css and js)
	// Prevent stale asset caching during development.
	noCache := func(h http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Cache-Control", "no-store")
			h.ServeHTTP(w, r)
		})
	}
	http.Handle("/js/", noCache(http.StripPrefix("/js/", http.FileServer(http.Dir("js")))))
	http.Handle("/style.css", noCache(http.FileServer(http.Dir("."))))
	http.HandleFunc("/api/register", api.Register)
	http.HandleFunc("/api/login", api.Login)
	http.HandleFunc("/api/logout", api.Logout)
	http.HandleFunc("/api/posts", api.CreatePost)
	http.HandleFunc("/api/posts/get", api.GetPosts)
	http.HandleFunc("/api/session", api.SessionStatus)
	http.HandleFunc("/api/user/me", api.UserMe)
	http.HandleFunc("/api/react", api.ReactToPost)
	http.HandleFunc("/api/comments", api.Comments)
	http.HandleFunc("/api/users", api.UsersList)
	// Direct messages
	http.HandleFunc("/api/dm/users", api.DMUsers)
	http.HandleFunc("/api/dm/history", api.DMHistory)
	http.HandleFunc("/api/dm/send", api.DMSend)
	http.HandleFunc("/ws", api.WS)

	// SPA handler for all other routes
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Prevent odd paths like '/login/api/login' from being handled by the SPA.
		// Real API routes are registered explicitly under '/api/...'.
		if strings.Contains(r.URL.Path, "/api") && !startsWith(r.URL.Path, "/api") || strings.Contains(r.URL.Path, "/js/") && !startsWith(r.URL.Path, "/js/") {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Block any unknown /api paths from falling through to the static file server
		// (prevents directory listing like /api/)
		if startsWith(r.URL.Path, "/api") {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}

		// Only serve index.html for GET requests that are not static files or API
		if r.Method == http.MethodGet &&
			r.URL.Path != "/style.css" &&
			!startsWith(r.URL.Path, "/js/") &&
			!startsWith(r.URL.Path, "/api/") {
			spaHandler(w, r)
			return
		}
		http.FileServer(http.Dir("./")).ServeHTTP(w, r)
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	addr := ":" + port
	log.Println("Server running at http://localhost" + addr)
	log.Fatal(http.ListenAndServe(addr, nil))
}

func startsWith(s, prefix string) bool {
	return len(s) >= len(prefix) && s[:len(prefix)] == prefix
}
