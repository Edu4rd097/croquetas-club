from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Respuestas de error uniformes: {"detail": ..., "errors": {...}}."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    data = response.data
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        return response
    if isinstance(data, list):
        response.data = {"detail": " ".join(str(x) for x in data), "errors": {}}
    else:
        first = next(iter(data.values()), "")
        if isinstance(first, list) and first:
            first = first[0]
        response.data = {"detail": str(first) or "Solicitud inválida.", "errors": data}
    return response
