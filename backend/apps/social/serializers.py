from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer

from .models import Comment, Post, PostMedia


class PostMediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = PostMedia
        fields = ["id", "kind", "url"]

    def get_url(self, obj):
        request = self.context.get("request")
        return request.build_absolute_uri(obj.file.url) if request else obj.file.url


class PostAnimalSerializer(serializers.Serializer):
    slug = serializers.CharField()
    name = serializers.CharField()
    species = serializers.CharField()
    cover = serializers.SerializerMethodField()

    def get_cover(self, obj):
        request = self.context.get("request")
        if not obj.cover:
            return None
        return request.build_absolute_uri(obj.cover.url) if request else obj.cover.url


class PostSerializer(serializers.ModelSerializer):
    author = PublicUserSerializer(read_only=True)
    animal = PostAnimalSerializer(read_only=True)
    media = PostMediaSerializer(many=True, read_only=True)
    likes_count = serializers.IntegerField(read_only=True)
    comments_count = serializers.IntegerField(read_only=True)
    liked = serializers.BooleanField(read_only=True, default=False)
    can_manage = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ["id", "animal", "author", "body", "media", "likes_count", "comments_count", "liked", "status",
                  "is_demo", "created_at", "can_manage"]

    def get_can_manage(self, obj):
        request = self.context.get("request")
        return bool(request and obj.animal.can_manage(request.user))


class PostCreateSerializer(serializers.Serializer):
    animal = serializers.SlugField()
    body = serializers.CharField(max_length=2000)
    files = serializers.ListField(child=serializers.FileField(), required=False, max_length=4, allow_empty=True)


class CommentSerializer(serializers.ModelSerializer):
    author = PublicUserSerializer(read_only=True)
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "author", "body", "created_at", "can_delete", "is_demo"]
        read_only_fields = ["id", "author", "created_at", "can_delete", "is_demo"]

    def get_can_delete(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return obj.author_id == request.user.pk or request.user.is_platform_admin or \
            obj.post.animal.can_manage(request.user)
