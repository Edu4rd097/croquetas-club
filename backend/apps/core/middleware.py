class SecurityHeadersMiddleware:
    """Cabeceras defensivas para todas las respuestas de la API."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self), payment=()")
        response.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if request.path.startswith("/api/"):
            response.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
            if request.method != "GET" or getattr(request, "user", None) and request.user.is_authenticated:
                response["Cache-Control"] = "no-store"
        return response
