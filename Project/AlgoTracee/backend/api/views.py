"""API endpoints for AlgoTrace."""
from django.contrib.auth import authenticate
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import exception_handler

from . import explain
from .models import Program
from .samples import SAMPLES
from .serializers import ProgramSerializer, RegisterSerializer
from .tracer import detect_structure, run_trace


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return Response({"detail": "Server error. Please try again."}, status=500)
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        return response
    if isinstance(data, dict) and data:
        key = next(iter(data))
        value = data[key]
        message = value[0] if isinstance(value, list) and value else str(value)
        response.data = {"detail": f"{key}: {message}", "errors": data}
    else:
        response.data = {"detail": str(data)}
    return response


def user_data(user):
    return {"id": user.id, "username": user.username, "email": user.email}


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok"})


@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_data(user)}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    username = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    user = authenticate(request=request, username=username, password=password)
    if user is None:
        return Response({"detail": "Invalid username or password."}, status=status.HTTP_400_BAD_REQUEST)
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_data(user)}, status=status.HTTP_200_OK)


@api_view(["GET"])
def me(request):
    return Response(user_data(request.user))


@api_view(["GET"])
@permission_classes([AllowAny])
def sample_list(request):
    return Response(SAMPLES)


class ProgramList(generics.ListCreateAPIView):
    serializer_class = ProgramSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        return Program.objects.filter(owner=self.request.user).order_by("-updated_at")

    def create(self, request, *args, **kwargs):
        data = {"title": request.data.get("title", ""),
                "notes": request.data.get("notes", ""),
                "code": request.data.get("code", "")}
        upload = request.FILES.get("file")
        if upload is not None:
            if not upload.name.lower().endswith(".py"):
                return Response({"detail": "Only .py files are allowed."}, status=400)
            if upload.size > 20_000:
                return Response({"detail": "The file must be 20 KB or smaller."}, status=400)
            try:
                data["code"] = upload.read().decode("utf-8")
            except UnicodeDecodeError:
                return Response({"detail": "The file must be plain UTF-8 text."}, status=400)
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save(owner=request.user, structure=detect_structure(serializer.validated_data["code"]))
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ProgramDetail(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProgramSerializer

    def get_queryset(self):
        return Program.objects.filter(owner=self.request.user)

    def perform_update(self, serializer):
        code = serializer.validated_data.get("code")
        extra = {"structure": detect_structure(code)} if code is not None else {}
        serializer.save(**extra)


@api_view(["POST"])
def program_trace(request, pk):
    program = get_object_or_404(Program, pk=pk, owner=request.user)
    return Response(run_trace(program.code))


@api_view(["POST"])
@permission_classes([AllowAny])
def trace_code(request):
    code = request.data.get("code")
    if not isinstance(code, str) or not code.strip():
        return Response({"detail": "Please send some Python code in the code field."}, status=400)
    return Response(run_trace(code))


@api_view(["POST"])
@permission_classes([AllowAny])
def ask(request):
    question = str(request.data.get("question", "")).strip()
    if not question:
        return Response({"detail": "Please type a question."}, status=400)
    step = request.data.get("step")
    code_line = str(request.data.get("code_line", ""))
    try:
        answer = explain.ask_gemini(question, step, code_line)
    except Exception:
        answer = None
    if answer:
        return Response({"answer": answer, "source": "ai"})
    return Response({"answer": explain.rule_answer(question, step, code_line), "source": "rules"})
