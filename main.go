package main

import (
	"real-time-forum/db"
	"real-time-forum/server"
)

func main() {
	db.InitDB()
	server.Server()
}
