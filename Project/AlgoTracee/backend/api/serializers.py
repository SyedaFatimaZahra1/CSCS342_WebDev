from django.contrib.auth.models import User
from rest_framework import serializers
from .models import Program


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(min_length=3, max_length=150, trim_whitespace=True,
        error_messages={"min_length": "Username must be at least 3 characters.",
                        "blank": "Username is required.", "required": "Username is required."})
    email = serializers.EmailField(trim_whitespace=True,
        error_messages={"invalid": "Enter a valid email address.",
                        "blank": "Email is required.", "required": "Email is required."})
    password = serializers.CharField(min_length=8, write_only=True, trim_whitespace=False,
        error_messages={"min_length": "Password must be at least 8 characters.",
                        "blank": "Password is required.", "required": "Password is required."})

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def create(self, validated_data):
        return User.objects.create_user(**validated_data)


class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = ["id", "title", "notes", "code", "structure", "created_at", "updated_at"]
        read_only_fields = ["id", "structure", "created_at", "updated_at"]

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Title is required.")
        if len(value) > 100:
            raise serializers.ValidationError("Title must be 100 characters or fewer.")
        return value

    def validate_code(self, value):
        if not value.strip():
            raise serializers.ValidationError("Code cannot be empty.")
        if len(value.encode("utf-8")) > 20_000:
            raise serializers.ValidationError("Code must be 20 KB or smaller.")
        return value
