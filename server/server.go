package server

import (
	"log"
	"net/http"

	"real-time-forum/api"
)

func spaHandler(w http.ResponseWriter, r *http.Request) {
	// Serve index.html for any non-API, non-static route
	http.ServeFile(w, r, "index.html")
}

func Server() {
	// Serve static files (including style.css and js)
	http.Handle("/js/", http.StripPrefix("/js/", http.FileServer(http.Dir("js"))))
	http.Handle("/style.css", http.FileServer(http.Dir(".")))
	http.HandleFunc("/api/register", api.Register)
	http.HandleFunc("/api/login", api.Login)
	http.HandleFunc("/api/logout", api.Logout)
	http.HandleFunc("/api/user-check", api.UserCheck)
	http.HandleFunc("/api/posts", api.CreatePost)
	http.HandleFunc("/api/posts/get", api.GetPosts)
	http.HandleFunc("/api/session", api.SessionStatus)
	http.HandleFunc("/api/user/me", api.UserMe)
	http.HandleFunc("/api/profile", api.UserMe)      // alias for SPA profile loader
	http.HandleFunc("/api/user/profile", api.UserMe) // compatibility aliases
	http.HandleFunc("/api/users/profile", api.UserMe)
	http.HandleFunc("/api/me/profile", api.UserMe)
	http.HandleFunc("/api/userinfo", api.UserMe)
	http.HandleFunc("/api/profile/get", api.UserMe)
	http.HandleFunc("/api/me", api.UserMe)
	http.HandleFunc("/api/user", api.UserMe)
	http.HandleFunc("/api/user/get", api.UserMe)
	http.HandleFunc("/api/follow", api.FollowHandler)
	http.HandleFunc("/api/followers", api.FollowersListHandler)
	http.HandleFunc("/api/following", api.FollowingListHandler)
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

	log.Println("Server running at http://localhost:8081")
	log.Fatal(http.ListenAndServe(":8081", nil))
}

func startsWith(s, prefix string) bool {
	return len(s) >= len(prefix) && s[:len(prefix)] == prefix
}
