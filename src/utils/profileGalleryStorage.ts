import type {
  PostPrivacySetting,
  ProfileGalleryStore,
  ProfilePhotoItem,
  SystemAlbumEngagement,
} from '../types/feed';

export const PROFILE_GALLERY_STORAGE_KEY = 'unisociety_popsocial_profile_gallery_v1';

const createDefaultEngagement = (initialLikes: number): SystemAlbumEngagement => ({
  likesCount: initialLikes,
  likedByMe: false,
  sharesCount: 0,
  comments: [],
});

const createDefaultProfileGalleryStore = (): ProfileGalleryStore => ({
  profilePhotos: [],
  coverPhotos: [],
  customAlbums: [],
  systemEngagement: {
    profile: createDefaultEngagement(18),
    cover: createDefaultEngagement(12),
    uploads: createDefaultEngagement(34),
  },
});

const sanitizePhotoList = (photos: unknown): ProfilePhotoItem[] => {
  if (!Array.isArray(photos)) return [];
  return photos.filter(
    (p): p is ProfilePhotoItem =>
      Boolean(
        p &&
          typeof p === 'object' &&
          typeof (p as ProfilePhotoItem).id === 'string' &&
          typeof (p as ProfilePhotoItem).url === 'string' &&
          !(p as ProfilePhotoItem).url.startsWith('blob:')
      )
  );
};

export const loadProfileGalleryFromStorage = (): ProfileGalleryStore => {
  const defaults = createDefaultProfileGalleryStore();
  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(PROFILE_GALLERY_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ProfileGalleryStore>;

    return {
      profilePhotos: sanitizePhotoList(parsed.profilePhotos),
      coverPhotos: sanitizePhotoList(parsed.coverPhotos),
      customAlbums: Array.isArray(parsed.customAlbums)
        ? parsed.customAlbums
            .filter((a) => a && typeof a === 'object' && typeof a.id === 'string')
            .map((a) => ({
              ...a,
              privacy: a.privacy ?? 'public',
              photos: sanitizePhotoList(a.photos),
              comments: Array.isArray(a.comments) ? a.comments : [],
              likesCount: typeof a.likesCount === 'number' ? a.likesCount : 0,
              likedByMe: Boolean(a.likedByMe),
              sharesCount: typeof a.sharesCount === 'number' ? a.sharesCount : 0,
            }))
        : [],
      systemEngagement: {
        profile: parsed.systemEngagement?.profile ?? defaults.systemEngagement.profile,
        cover: parsed.systemEngagement?.cover ?? defaults.systemEngagement.cover,
        uploads: parsed.systemEngagement?.uploads ?? defaults.systemEngagement.uploads,
      },
    };
  } catch {
    return defaults;
  }
};

export const saveProfileGalleryToStorage = (store: ProfileGalleryStore): boolean => {
  if (typeof window === 'undefined') return true;
  try {
    const sanitized: ProfileGalleryStore = {
      ...store,
      profilePhotos: store.profilePhotos.filter((p) => !p.url.startsWith('blob:')),
      coverPhotos: store.coverPhotos.filter((p) => !p.url.startsWith('blob:')),
      customAlbums: store.customAlbums.map((album) => ({
        ...album,
        photos: album.photos.filter((p) => !p.url.startsWith('blob:')),
      })),
    };
    window.localStorage.setItem(PROFILE_GALLERY_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
};

export type ProfileViewerRole = 'owner' | 'friend' | 'public';

/**
 * Strictly enforces photo/album privacy visibility rules based on viewer relationship:
 * - public: visible to everyone
 * - followers: visible to owner & friends/followers
 * - only-me: visible ONLY to the account owner
 */
export const canViewerSeePrivacy = (
  privacy: PostPrivacySetting | undefined,
  viewerRole: ProfileViewerRole
): boolean => {
  const effective: PostPrivacySetting = privacy ?? 'public';
  if (viewerRole === 'owner') return true;
  if (effective === 'public') return true;
  if (effective === 'followers') return viewerRole === 'friend';
  return false;
};

export const getPrivacyThaiLabel = (privacy: PostPrivacySetting | undefined): string => {
  switch (privacy ?? 'public') {
    case 'public':
      return 'สาธารณะ';
    case 'followers':
      return 'เฉพาะเพื่อน/ผู้ติดตาม';
    case 'only-me':
      return 'เฉพาะฉัน';
  }
};
