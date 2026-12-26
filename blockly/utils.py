from django.http import JsonResponse


def handle_json_response(success=True, data=None, error=None, status=200):
    """Standart JSON yanıtları için yardımcı fonksiyon"""
    response = {'success': success}
    if data is not None:
        response.update(data)
    if error is not None:
        response['error'] = error
    return JsonResponse(response, status=status)
