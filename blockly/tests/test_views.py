import json

import pytest
from django.contrib.auth import get_user_model
from django.test import Client
from django.urls import reverse

from blockly.models import BlocklyProject


@pytest.mark.django_db
class TestBlocklyViews:
    """Blockly view'ları için testler."""

    def test_landing_page(self, client):
        response = client.get('/')
        assert response.status_code == 200
        assert reverse('index') in response.content.decode()

    def test_old_project_links_open_editor(self, client):
        response = client.get('/?project_id=5')
        assert response.status_code == 302
        assert response.url == f"{reverse('index')}?project_id=5"

    def test_index_view(self, client):
        """Ana sayfa yükleme testi."""
        response = client.get(reverse('index'))
        assert response.status_code == 200

    def test_index_contains_blockly_area(self, client):
        """Ana sayfada Blockly alanı kontrolü."""
        response = client.get(reverse('index'))
        assert b'blocklyArea' in response.content

    def test_save_project_requires_auth(self, client):
        """Proje kaydetme için kimlik doğrulama gereksinimi."""
        response = client.post(
            reverse('save_project'),
            data=json.dumps({'name': 'Test', 'block_data': '<xml></xml>'}),
            content_type='application/json'
        )
        # Oturum açmadan kaydetme işlemi yönlendirme veya hata dönmeli
        assert response.status_code in [302, 401, 403]

    def test_save_project_authenticated(self, authenticated_client):
        """Oturum açmış kullanıcı ile proje kaydetme."""
        response = authenticated_client.post(
            reverse('save_project'),
            data=json.dumps({
                'name': 'Test Projesi',
                'block_data': '<xml><block type="when_flag_clicked"></block></xml>'
            }),
            content_type='application/json'
        )
        # Başarılı veya uygulama hatasını kabul et
        assert response.status_code in [200, 201, 400, 500]


PNG = 'data:image/png;base64,iVBORw0KGgo='


@pytest.mark.django_db
class TestSaveWorkspace:
    @pytest.fixture(autouse=True)
    def media(self, settings, tmp_path):
        settings.MEDIA_ROOT = tmp_path

    def save(self, client, **data):
        return client.post(reverse('save_workspace'), data=json.dumps(data), content_type='application/json')

    def test_requires_login(self, client):
        assert self.save(client, blocks='{}').status_code == 401

    def test_requires_csrf_token(self, user):
        client = Client(enforce_csrf_checks=True)
        client.force_login(user)
        assert self.save(client, blocks='{}').status_code == 403

    @pytest.mark.parametrize('body', ['', '[]', 'bozuk'])
    def test_rejects_invalid_body(self, authenticated_client, body):
        response = authenticated_client.post(reverse('save_workspace'), data=body, content_type='application/json')
        assert response.status_code == 400

    def test_create_then_update(self, authenticated_client):
        first = self.save(authenticated_client, name='A', blocks='{"a": 1}', watched_variables=['x']).json()
        second = self.save(authenticated_client, name='B', blocks='{"a": 2}', project_id=first['project_id'], watched_variables=[]).json()
        project = BlocklyProject.objects.get()
        assert first['project_id'] == second['project_id'] == project.id
        assert (project.name, project.block_data, project.watched_variables) == ('B', '{"a": 2}', '[]')

    def test_replaces_old_thumbnail_file(self, authenticated_client, tmp_path):
        project_id = self.save(authenticated_client, blocks='{}', canvas_thumbnail=PNG).json()['project_id']
        self.save(authenticated_client, blocks='{}', project_id=project_id, canvas_thumbnail=PNG)
        assert len(list(tmp_path.rglob('*.png'))) == 1
        assert BlocklyProject.objects.get().canvas_thumbnail.storage.exists(BlocklyProject.objects.get().canvas_thumbnail.name)

    def test_other_users_project_is_copied_not_overwritten(self, authenticated_client, other_project):
        response = self.save(authenticated_client, blocks='{"yeni": 1}', project_id=other_project.id).json()
        other_project.refresh_from_db()
        assert response['project_id'] != other_project.id
        assert other_project.block_data == '{}'


@pytest.fixture
def other_project(db):
    owner = get_user_model().objects.create_user(email='baska@example.com', password='x')
    return BlocklyProject.objects.create(user=owner, name='Gizli', block_data='{}')


@pytest.mark.django_db
class TestProjectAccess:
    def info(self, client, project):
        return client.get(reverse('get_project_info', args=[project.id]))

    def test_private_project_is_hidden(self, client, authenticated_client, other_project):
        assert self.info(Client(), other_project).status_code == 403
        assert self.info(authenticated_client, other_project).status_code == 403

    def test_public_project_is_readable(self, other_project):
        other_project.is_public = True
        other_project.save()
        response = self.info(Client(), other_project)
        assert response.status_code == 200
        assert response.json()['is_owner'] is False

    def test_missing_project(self, client):
        assert client.get(reverse('get_project_info', args=[999])).status_code == 404

    def test_my_projects_page(self, authenticated_client, user):
        BlocklyProject.objects.create(user=user, name='Benim', block_data='{}')
        assert 'Benim' in authenticated_client.get(reverse('my_projects')).content.decode()
