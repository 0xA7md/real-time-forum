package main

 import (
"real-time-forum/server"
"real-time-forum/db"
 )

func main() {
	 go db.InitDB()
	 server.Server()

}