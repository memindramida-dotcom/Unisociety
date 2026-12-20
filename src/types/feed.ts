import type {
  StoryCropAspect,
  StoryEffectId,
  StoryMusicTrack,
  StoryOverlayItem,
} from '../components/feed/storiesAndClipsData';
import type { AudioMixSettings } from '../utils/storyMusicEngine';

export type ReactionKind =
  | 'like'
  | 'love'
  | 'care'
  | 'haha'
  | 'wow'
  | 'sad'
  | 'angry'
  | 'heart'
  | 'sparkle'
  | 'clap';

export type CanonicalReactionKind =
  | 'like'
  | 'love'
  | 'care'
  | 'haha'
  | 'wow'
  | 'sad'
  | 'angry';

export type FeedAvatarVariant =
  | 'songkhun'
  | 'nene'
  | 'pmark'
  | 'somsai'
  | 'boss'
  | 'milin'
  | 'tonnam'
  | 'khaohom'
  | 'ramida';

export type PostPrivacySetting = 'public' | 'followers' | 'only-me';
export type PostCommentPermission = 'everyone' | 'followers' | 'mentioned';

export interface LiveStreamer {
  id: string;
  name: string;
  title: string;
  viewers: number;
  category: string;
  avatarVariant: 'songkhun' | 'nene' | 'pmark' | 'somsai' | 'boss' | 'milin' | 'tonnam';
  initialChat: Array<{ id: string; author: string; text: string }>;
}

export interface FeedComment {
  id: string;
  authorId?: string;
  author: string;
  authorAvatar?: FeedAvatarVariant;
  authorAvatarUrl?: string;
  text: string;
  imageUrl?: string;
  timeAgo: string;
  createdAt?: number;
  isPinned?: boolean;
  isEdited?: boolean;
  likesCount?: number;
  likedByMe?: boolean;
  myReaction?: ReactionKind;
  replies?: FeedComment[];
}

export type FeedMediaType = 'image' | 'video' | 'ai-image';

export interface FeedMediaItem {
  id: string;
  kind: 'image' | 'video';
  url: string;
  posterUrl?: string;
  cloudVideoId?: string;
  cloudVideoChunks?: number;
  cloudVideoMime?: string;
  fileName?: string;
  fileSizeLabel?: string;
  isSessionOnly?: boolean;
  // Story-style polish metadata for Feed photos & videos
  overlays?: StoryOverlayItem[];
  effectId?: StoryEffectId;
  cropAspect?: StoryCropAspect;
  mediaZoom?: number;
  panNormX?: number;
  panNormY?: number;
}

export type PhotoMotionStyle = 'auto-beat' | 'cinematic-chill' | 'upbeat-pop' | 'shuffle-dynamic';

export interface PhotoMotionConfig {
  enabled: boolean;
  style: PhotoMotionStyle;
  shuffleOrder?: boolean;
  secondsPerSlide?: number;
}

export type FeedLinkPreviewMediaType = 'embed' | 'video' | 'audio' | 'image' | 'article';

export interface FeedLinkPreview {
  url: string;
  domain: string;
  title: string;
  description?: string;
  imageUrl?: string;
  siteName?: string;
  faviconUrl?: string;
  mediaType: FeedLinkPreviewMediaType;
  embedUrl?: string;
  provider?: string;
  providerName?: string;
}

export interface FeedPost {
  id: string;
  authorId?: string;
  authorName: string;
  authorAvatar: 'khaohom' | 'pmark' | 'somsai' | 'nene' | 'ramida';
  authorAvatarUrl?: string;
  timeAgo: string;
  createdAt?: number;
  location: string;
  isFollowing: boolean;
  isPinned?: boolean;
  content: string;
  hashtags: string[];
  media?: FeedMediaItem[];
  mediaType?: FeedMediaType;
  mediaScene?: 'ari-cafe' | 'doi-suthep-clip' | 'thai-ai-pavilion' | 'community-sunset';
  uploadedMediaUrl?: string;
  uploadedMediaFileName?: string;
  videoDuration?: string;
  isAiGenerated?: boolean;
  musicTrack?: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  photoMotion?: PhotoMotionConfig;
  linkPreview?: FeedLinkPreview;
  likesCount: number;
  likedByMe: boolean;
  myReaction?: ReactionKind;
  sharesCount: number;
  comments: FeedComment[];
  // Post management settings
  isSaved?: boolean;
  notificationsMuted?: boolean;
  privacy?: PostPrivacySetting;
  commentPermission?: PostCommentPermission;
  linkedProducts?: string[];
  isEdited?: boolean;
  // Separate data routing: profile-created posts stay on Profile until explicitly shared to Main Feed
  origin?: 'feed' | 'profile';
  publishedToFeed?: boolean;
}

export interface TrashedFeedPost {
  post: FeedPost;
  trashedAt: number;
}

export interface ArchivedFeedPost {
  post: FeedPost;
  archivedAt: number;
}

export type AlbumKind = 'profile' | 'cover' | 'uploads' | 'custom';

export interface ProfilePhotoItem {
  id: string;
  url: string;
  caption?: string;
  fileName?: string;
  createdAt: number;
  privacy: PostPrivacySetting;
  sourcePostId?: string;
  sourceMediaId?: string;
  albumId: string;
  isSceneFallback?: boolean;
  mediaScene?: FeedPost['mediaScene'];
}

export interface CustomPhotoAlbum {
  id: string;
  title: string;
  description?: string;
  privacy: PostPrivacySetting;
  createdAt: number;
  photos: ProfilePhotoItem[];
  likesCount: number;
  likedByMe: boolean;
  myReaction?: ReactionKind;
  sharesCount: number;
  comments: FeedComment[];
}

export interface SystemAlbumEngagement {
  likesCount: number;
  likedByMe: boolean;
  myReaction?: ReactionKind;
  sharesCount: number;
  comments: FeedComment[];
}

export interface ProfileGalleryStore {
  profilePhotos: ProfilePhotoItem[];
  coverPhotos: ProfilePhotoItem[];
  customAlbums: CustomPhotoAlbum[];
  systemEngagement: Record<'profile' | 'cover' | 'uploads', SystemAlbumEngagement>;
}
