document.getElementById('refreshCaptcha').addEventListener('click', async () => {
    const response = await fetch('/captcha/refresh/', {
        headers: {'X-Requested-With': 'XMLHttpRequest'}
    });
    if (!response.ok) return;
    const data = await response.json();
    document.querySelector('img.captcha').src = data.image_url;
    document.getElementById('id_captcha_0').value = data.key;
    const input = document.getElementById('id_captcha_1');
    input.value = '';
    input.focus();
});
