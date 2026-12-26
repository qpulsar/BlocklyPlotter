import base64
import binascii
import json
import logging

from django.contrib.auth.decorators import login_required
from django.core.files.base import ContentFile
from django.db.models import Q
from django.http import FileResponse, Http404, HttpResponseRedirect, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie

from .models import BlocklyProject
from .utils import handle_json_response

logger = logging.getLogger(__name__)

PNG_PREFIX = 'data:image/png;base64,'


def landing(request):
    # Editör eskiden kök adresteydi; kayıtlı proje bağlantıları çalışmaya devam eder
    if request.GET.get('project_id'):
        return redirect(f"{reverse('index')}?{request.GET.urlencode()}")
    return render(request, 'landing.html')


@ensure_csrf_cookie
def index(request):
    return render(request, 'index.html')


def _store_thumbnail(project, field_name, data_url):
    """Önizlemeyi dosyaya yazar ve bir önceki dosyayı siler."""
    if not isinstance(data_url, str) or not data_url.startswith(PNG_PREFIX):
        return
    try:
        content = base64.b64decode(data_url[len(PNG_PREFIX):], validate=True)
    except binascii.Error:
        logger.warning("Proje %s için geçersiz önizleme verisi", project.id)
        return
    field = getattr(project, field_name)
    previous, storage = field.name, field.storage
    kind = field_name.removesuffix('_thumbnail')
    field.save(f"{kind}_{project.id}_{int(timezone.now().timestamp())}.png", ContentFile(content), save=False)
    if previous and previous != field.name:
        storage.delete(previous)
    # Dosya varken veritabanında ikinci bir kopya tutulmaz
    setattr(project, f'{field_name}_base64', None)


def save_workspace(request):
    if request.method != 'POST':
        return handle_json_response(success=False, error='Geçersiz istek metodu!', status=405)
    if not request.user.is_authenticated:
        return handle_json_response(success=False, error='Lütfen önce giriş yapın!', status=401)

    try:
        data = json.loads(request.body)
    except ValueError:
        data = None
    if not isinstance(data, dict):
        return handle_json_response(success=False, error='Geçersiz veri!', status=400)

    blocks = data.get('blocks')
    if not blocks:
        return handle_json_response(success=False, error='Block verisi boş olamaz!', status=400)

    project_id = data.get('project_id')
    project = None
    if str(project_id or '').isdigit():
        project = BlocklyProject.objects.filter(id=project_id, user=request.user).first()
    created = project is None
    if created:
        project = BlocklyProject(user=request.user)

    project.name = (str(data.get('name') or '').strip() or 'isimsiz')[:255]
    project.block_data = blocks if isinstance(blocks, str) else json.dumps(blocks)
    watched = data.get('watched_variables')
    if isinstance(watched, list):
        project.watched_variables = json.dumps(watched)
    project.save()  # önizleme dosya adları için id gerekir

    _store_thumbnail(project, 'canvas_thumbnail', data.get('canvas_thumbnail'))
    _store_thumbnail(project, 'block_thumbnail', data.get('block_thumbnail'))
    project.save()

    return handle_json_response(data={
        'message': 'Proje başarıyla kaydedildi' if created else 'Proje başarıyla güncellendi',
        'project_id': project.id,
        'created_at': project.created_at,
    })


@login_required
def delete_project(request, project_id):
    """Kullanıcının projesini silmek için view fonksiyonu"""
    project = get_object_or_404(BlocklyProject, id=project_id, user=request.user)
    
    if request.method == 'POST':
        # Proje thumbnail'lerini temizle
        if project.canvas_thumbnail:
            project.canvas_thumbnail.delete(save=False)
        if project.block_thumbnail:
            project.block_thumbnail.delete(save=False)
        
        # Projeyi sil
        project.delete()
        
        return redirect('my_projects')
    
    return HttpResponseRedirect(reverse('my_projects'))


@login_required
def get_share_status(request, project_id):
    """Projenin paylaşım durumunu döndüren API"""
    project = get_object_or_404(BlocklyProject, id=project_id, user=request.user)
    
    return JsonResponse({
        'is_public': project.is_public
    })


@login_required
def update_share_status(request, project_id):
    """Projenin paylaşım durumunu güncelleyen API"""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'Invalid request method'})
    
    project = get_object_or_404(BlocklyProject, id=project_id, user=request.user)
    
    try:
        data = json.loads(request.body)
        is_public = data.get('is_public', False)
        
        project.is_public = bool(is_public)
        project.save()
        
        return JsonResponse({'success': True})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)})


@login_required
def update_project_name(request, project_id):
    """Proje ismini güncelleyen API"""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'Invalid request method'})
    
    project = get_object_or_404(BlocklyProject, id=project_id, user=request.user)
    
    try:
        data = json.loads(request.body)
        new_name = data.get('name', '').strip()
        
        if not new_name:
            return JsonResponse({'success': False, 'error': 'Proje ismi boş olamaz'})
        
        project.name = new_name
        project.save()
        
        return JsonResponse({'success': True})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)})


@login_required
def update_project_description(request, project_id):
    """
    Proje açıklamasını güncelleyen API
    """
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'Sadece POST istekleri kabul edilir'})
    
    try:
        project = get_object_or_404(BlocklyProject, id=project_id, user=request.user)
        data = json.loads(request.body)
        description = data.get('description', '')
        
        # Açıklamayı güncelle
        project.description = description
        project.updated_at = timezone.now()
        project.save()
        
        return JsonResponse({'success': True})
    except Exception as e:
        logger.error(f"Proje açıklaması güncellenirken hata oluştu: {str(e)}")
        return JsonResponse({'success': False, 'error': str(e)})


@login_required
def view_shared_project(request, project_id):
    """Paylaşılan projeyi görüntülemek için view fonksiyonu"""
    project = get_object_or_404(BlocklyProject, id=project_id)
    
    # Proje sahibi değilse ve proje herkese açık değilse erişimi reddet
    if project.user != request.user and not project.is_public:
        return HttpResponseRedirect(reverse('index'))
    
    return HttpResponseRedirect(f"{reverse('index')}?project_id={project_id}")


@login_required
def project_detail(request, project_id):
    """Proje detay sayfasını görüntülemek için view fonksiyonu"""
    project = get_object_or_404(BlocklyProject, id=project_id)
    
    # Proje sahibi değilse ve proje herkese açık değilse erişimi reddet
    if project.user != request.user and not project.is_public:
        return HttpResponseRedirect(reverse('index'))
    
    return render(request, 'users/project_detail.html', {'project': project})


def get_project_info(request, project_id):
    """Proje bilgilerini JSON formatında döndüren API"""
    try:
        project = get_object_or_404(BlocklyProject, id=project_id)
    except Http404:
        return handle_json_response(success=False, error='Proje bulunamadı.', status=404)

    # Oturum açmamış ziyaretçi de yalnızca herkese açık projeleri görebilir
    is_owner = project.user_id == request.user.pk
    if not is_owner and not project.is_public:
        return handle_json_response(success=False, error='Bu projeye erişim izniniz yok.', status=403)

    try:
        watched_variables = json.loads(project.watched_variables or '[]')
    except ValueError:
        watched_variables = []

    return JsonResponse({
        'success': True,
        'project_id': project.id,
        'project_name': project.name,
        'description': project.description,
        'created_at': project.created_at,
        'updated_at': project.updated_at,
        'is_public': project.is_public,
        'is_owner': is_owner,
        'xml_data': project.block_data,
        'watched_variables': watched_variables,
    })


def thumbnail(request, name):
    """Önizleme görselini yalnızca proje sahibine veya proje herkese açıksa sunar"""
    path = f'thumbnails/{name}'
    project = get_object_or_404(BlocklyProject, Q(canvas_thumbnail=path) | Q(block_thumbnail=path))
    if project.user != request.user and not project.is_public:
        raise Http404
    field = project.canvas_thumbnail if project.canvas_thumbnail.name == path else project.block_thumbnail
    try:
        response = FileResponse(field.open('rb'), content_type='image/png')
    except FileNotFoundError:
        raise Http404
    response['Cache-Control'] = 'private, max-age=3600'
    return response
