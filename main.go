package main

import (
	"net/http"
)

func main() {
	// Initialize the server
	http.HandleFunc("/", homeHandler)

	// API routes

	// Start the server
	http.ListenAndServe(":8080", nil)
}
