from django.urls import path
from . import views

urlpatterns = [
    path("health/", views.health, name="health"),
    path("auth/register/", views.register, name="register"),
    path("auth/login/", views.login, name="login"),
    path("auth/me/", views.me, name="me"),
    path("samples/", views.sample_list, name="samples"),
    path("programs/", views.ProgramList.as_view(), name="program-list"),
    path("programs/<int:pk>/", views.ProgramDetail.as_view(), name="program-detail"),
    path("programs/<int:pk>/trace/", views.program_trace, name="program-trace"),
    path("trace/", views.trace_code, name="trace"),
    path("ask/", views.ask, name="ask"),
]
