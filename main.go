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
	http.HandleFunc("/api/session", api.SessionStatus)
	http.HandleFunc("/api/posts/create", api.CreatePost)
	http.HandleFunc("/api/posts/get", api.GetPosts)
	http.HandleFunc("/api/reactions", api.Reactions)
	http.HandleFunc("/api/comments", api.Comments)
	http.HandleFunc("/api/user/me", api.UserMe)
	http.HandleFunc("/api/profile", api.UserMe)
	http.HandleFunc("/api/user/profile", api.UserMe)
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

	http.ListenAndServe(":8080", nil)
}
