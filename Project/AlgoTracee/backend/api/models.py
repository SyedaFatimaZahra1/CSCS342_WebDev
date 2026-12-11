from django.contrib.auth.models import User
from django.db import models


class Program(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='programs')
    title = models.CharField(max_length=100)
    notes = models.TextField(blank=True, default='')
    code = models.TextField()
    structure = models.CharField(max_length=20, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title