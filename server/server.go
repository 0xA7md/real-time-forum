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

    // SPA handler for all other routes
    http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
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

    log.Println("Server running at http://localhost:8080")
    log.Fatal(http.ListenAndServe(":8080", nil))
}

func startsWith(s, prefix string) bool {
    return len(s) >= len(prefix) && s[:len(prefix)] == prefix
}
