from django.shortcuts import render, redirect
from django.contrib.auth.forms import UserCreationForm, AuthenticationForm
from django.contrib import messages
from django.contrib.auth import login, authenticate, logout
from django.contrib.auth.decorators import login_required
from django import forms
from captcha.fields import CaptchaField
from users.models import CustomUser

from blockly.models import BlocklyProject
from .utils import handle_user_messages, handle_auth_redirect
from django.shortcuts import render
from django.contrib.auth.decorators import login_required

class SignUpForm(UserCreationForm):
    email = forms.EmailField(max_length=254, required=True, help_text='Required. Enter a valid email address.')

    captcha = CaptchaField(
        label='Görseldeki harfleri yazın',
        error_messages={'invalid': 'Doğrulama kodu hatalı veya süresi dolmuş. Lütfen yeni kodu yazın.'},
    )

    class Meta:
        model = CustomUser
        fields = ('email', 'password1', 'password2')

def signup(request):
    if request.method == 'POST':
        form = SignUpForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user, backend='django.contrib.auth.backends.ModelBackend')
            return redirect('index')  # Replace 'home' with your desired redirect URL
    else:
        form = SignUpForm()
    return render(request, 'registration/signup.html', {'form': form})

def login_view(request):
    if request.method == 'POST':
        # Hesabın var olup olmadığı belli olmasın diye tek hata mesajı kullanılır
        user = authenticate(
            request,
            username=request.POST.get('email', ''),
            password=request.POST.get('password', ''),
        )
        if user is not None:
            login(request, user)
            return redirect('index')
        messages.error(request, 'Geçersiz e-posta veya şifre')

    return render(request, 'users/login.html')

def logout_view(request):
    logout(request)
    handle_user_messages(request, "Başarıyla çıkış yaptınız.")
    return redirect('index')

@login_required
def profile(request):
    return render(request, 'profile.html', {'user': request.user})

@login_required
def my_projects(request):
    projects = BlocklyProject.objects.filter(user=request.user).defer('block_data').order_by('-updated_at')
    return render(request, 'users/my_projects.html', {'projects': projects})
