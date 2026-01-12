package main

import (
	"net/http"
	"real-time-forum/api"
	"real-time-forum/db"
)

func main() {
	db.InitDB()

	fs := http.FileServer(http.Dir("./"))
	http.Handle("/", fs)

	http.HandleFunc("/api/register", api.Register)
	http.HandleFunc("/api/login", api.Login)
	http.HandleFunc("/api/logout", api.Logout)
	http.HandleFunc("/api/session", api.Session)
	http.HandleFunc("/api/posts/create", api.CreatePost)
	http.HandleFunc("/api/posts/get", api.GetPosts)
	http.HandleFunc("/api/reactions", api.Reactions)
	http.HandleFunc("/api/comments", api.Comments)
	http.HandleFunc("/api/user/me", api.UserMe)

	http.ListenAndServe(":8080", nil)
}
