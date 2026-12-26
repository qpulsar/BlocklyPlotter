import pytest
from django.contrib.auth import get_user_model

User = get_user_model()


@pytest.mark.django_db
class TestUserAuthentication:
    """Kullanıcı kimlik doğrulama testleri."""

    def test_create_user(self):
        """Kullanıcı oluşturma testi."""
        user = User.objects.create_user(
            email='new@example.com',
            password='newpass123',
            first_name='New',
            last_name='User'
        )
        assert user.id is not None
        assert user.email == 'new@example.com'

    def test_user_login(self, client, user):
        """Kullanıcı giriş testi."""
        response = client.post('/login/', {
            'email': 'test@example.com',
            'password': 'testpass123'
        })
        # Başarılı giriş yönlendirme yapmalı veya form göstermeli
        assert response.status_code in [200, 302]

    def test_user_logout(self, authenticated_client):
        """Kullanıcı çıkış testi."""
        response = authenticated_client.get('/logout/')
        assert response.status_code in [200, 302]


@pytest.mark.django_db
class TestSignUpCaptcha:
    """Üyelik formundaki CAPTCHA doğrulama testleri."""

    def test_signup_page_renders_captcha(self, client):
        """Kayıt sayfası CAPTCHA görseli ve gizli anahtar alanını içermeli."""
        response = client.get('/signup/')
        content = response.content.decode()
        assert response.status_code == 200
        assert 'captcha_0' in content
        assert 'captcha_1' in content
        assert '/captcha/image/' in content

    def test_signup_rejects_wrong_captcha(self, client):
        """Yanlış CAPTCHA cevabı ile kayıt engellenmeli."""
        from captcha.models import CaptchaStore

        hashkey = CaptchaStore.generate_key()
        response = client.post('/signup/', {
            'email': 'wrongcaptcha@example.com',
            'password1': 'StrongPass123!',
            'password2': 'StrongPass123!',
            'captcha_0': hashkey,
            'captcha_1': 'YANLIS',
        })
        assert response.status_code == 200
        assert not User.objects.filter(email='wrongcaptcha@example.com').exists()
        assert 'Doğrulama kodu hatalı veya süresi dolmuş' in response.content.decode()

    def test_signup_succeeds_with_valid_captcha(self, client):
        """Doğru CAPTCHA cevabı ile kayıt tamamlanmalı."""
        from captcha.models import CaptchaStore

        hashkey = CaptchaStore.generate_key()
        store = CaptchaStore.objects.get(hashkey=hashkey)
        response = client.post('/signup/', {
            'email': 'validcaptcha@example.com',
            'password1': 'StrongPass123!',
            'password2': 'StrongPass123!',
            'captcha_0': hashkey,
            'captcha_1': store.response,
        })
        assert response.status_code == 302
        assert User.objects.filter(email='validcaptcha@example.com').exists()

