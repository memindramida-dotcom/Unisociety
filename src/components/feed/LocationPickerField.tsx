import React, { useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';

interface PlaceSuggestion {
  id: string;
  label: string;
  sublabel?: string;
  source: 'gps' | 'nearby' | 'search';
}

const CURATED_PLACES: Array<{ label: string; sublabel: string; lat: number; lon: number }> = [
  { label: 'อารีย์, กรุงเทพมหานคร', sublabel: 'เขตพญาไท · ย่านคาเฟ่และไลฟ์สไตล์', lat: 13.7796, lon: 100.5447 },
  { label: 'สยาม, กรุงเทพมหานคร', sublabel: 'เขตปทุมวัน · ใจกลางเมือง', lat: 13.7466, lon: 100.5347 },
  { label: 'ทองหล่อ, กรุงเทพมหานคร', sublabel: 'เขตวัฒนา · คอมมูนิตี้และร้านอาหาร', lat: 13.7327, lon: 100.5831 },
  { label: 'ไอคอนสยาม, กรุงเทพมหานคร', sublabel: 'ริมแม่น้ำเจ้าพระยา · คลองสาน', lat: 13.7267, lon: 100.5101 },
  { label: 'สวนเบญจกิติ, กรุงเทพมหานคร', sublabel: 'สวนสาธารณะ · คลองเตย', lat: 13.7302, lon: 100.5582 },
  { label: 'นิมมานเหมินท์, เชียงใหม่', sublabel: 'อำเภอเมืองเชียงใหม่', lat: 18.7985, lon: 98.9673 },
  { label: 'ดอยสุเทพ, เชียงใหม่', sublabel: 'อุทยานแห่งชาติดอยสุเทพ-ปุย', lat: 18.8049, lon: 98.9216 },
  { label: 'ป่าตอง, ภูเก็ต', sublabel: 'จังหวัดภูเก็ต · ชายหาด', lat: 7.8965, lon: 98.2966 },
  { label: 'เมืองเก่าภูเก็ต, ภูเก็ต', sublabel: 'ย่านชิโนโปรตุกีส · ภูเก็ต', lat: 7.8848, lon: 98.3911 },
  { label: 'พัทยา, ชลบุรี', sublabel: 'จังหวัดชลบุรี · ชายทะเล', lat: 12.9236, lon: 100.8825 },
  { label: 'ขอนแก่น', sublabel: 'จังหวัดขอนแก่น · ภาคตะวันออกเฉียงเหนือ', lat: 16.4419, lon: 102.8359 },
  { label: 'หัวหิน, ประจวบคีรีขันธ์', sublabel: 'ชายทะเลหัวหิน', lat: 12.5684, lon: 99.9577 },
  { label: 'เกาะสมุย, สุราษฎร์ธานี', sublabel: 'จังหวัดสุราษฎร์ธานี', lat: 9.5120, lon: 100.0136 },
  { label: 'อ่าวนาง, กระบี่', sublabel: 'จังหวัดกระบี่', lat: 8.0323, lon: 98.8239 },
];

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

interface LocationPickerFieldProps {
  value: string;
  onChange: (nextLocation: string) => void;
  compact?: boolean;
  label?: string;
}

export const LocationPickerField: React.FC<LocationPickerFieldProps> = ({
  value,
  onChange,
  compact = false,
  label = 'สถานที่ (ไม่บังคับ)',
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [nearbyPlaces, setNearbyPlaces] = useState<PlaceSuggestion[]>([]);
  const [remoteResults, setRemoteResults] = useState<PlaceSuggestion[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Close suggestions dropdown cleanly on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [dropdownOpen]);

  // Debounced smart remote place search (OpenStreetMap Nominatim, graceful fallback if offline)
  useEffect(() => {
    const query = value.trim();
    if (!dropdownOpen || query.length < 2) {
      setRemoteResults([]);
      setIsSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingRemote(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=4&accept-language=th&q=${encodeURIComponent(
          query
        )}`;
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error('Search request failed');
        const data = (await response.json()) as Array<{
          place_id: number;
          display_name: string;
          name?: string;
          address?: {
            suburb?: string;
            city_district?: string;
            city?: string;
            town?: string;
            state?: string;
            province?: string;
          };
        }>;
        const mapped: PlaceSuggestion[] = data.map((item) => {
          const primary =
            item.name ||
            item.address?.suburb ||
            item.address?.city_district ||
            item.display_name.split(',')[0];
          const region =
            item.address?.province ||
            item.address?.state ||
            item.address?.city ||
            item.address?.town;
          const cleanLabel =
            region && !primary.includes(region) ? `${primary}, ${region}` : primary;
          return {
            id: `osm-${item.place_id}`,
            label: cleanLabel,
            sublabel: item.display_name,
            source: 'search',
          };
        });
        setRemoteResults(mapped);
      } catch {
        setRemoteResults([]);
      } finally {
        setIsSearchingRemote(false);
      }
    }, 360);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, dropdownOpen]);

  const handleUseCurrentGps = () => {
    setGpsStatusMessage(null);
    setDropdownOpen(true);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatusMessage('เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS คุณสามารถพิมพ์หรือเลือกสถานที่เองได้');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;

        // Compute nearest curated Thai landmarks for immediate nearby choices
        const sortedNearby: PlaceSuggestion[] = [...CURATED_PLACES]
          .map((p) => ({
            ...p,
            distKm: haversineKm(latitude, longitude, p.lat, p.lon),
          }))
          .sort((a, b) => a.distKm - b.distKm)
          .slice(0, 4)
          .map((p, idx) => ({
            id: `near-${idx}`,
            label: p.label,
            sublabel:
              p.distKm < 1
                ? `ใกล้คุณ (~${Math.round(p.distKm * 1000)} ม.)`
                : `ห่างประมาณ ${p.distKm.toFixed(1)} กม.`,
            source: 'nearby',
          }));

        setNearbyPlaces(sortedNearby);

        try {
          const reverseUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
            String(latitude)
          )}&lon=${encodeURIComponent(String(longitude))}&accept-language=th`;
          const res = await fetch(reverseUrl, { headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error('Reverse geocode failed');
          const data = (await res.json()) as {
            display_name?: string;
            address?: {
              road?: string;
              suburb?: string;
              neighbourhood?: string;
              city_district?: string;
              city?: string;
              town?: string;
              state?: string;
              province?: string;
            };
          };

          const addr = data.address;
          const localArea =
            addr?.suburb || addr?.neighbourhood || addr?.city_district || addr?.road || '';
          const province = addr?.province || addr?.state || addr?.city || addr?.town || '';
          const resolvedLabel =
            localArea && province && !localArea.includes(province)
              ? `${localArea}, ${province}`
              : localArea ||
                province ||
                data.display_name?.split(',').slice(0, 2).join(', ') ||
                `พิกัดปัจจุบัน (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;

          onChange(resolvedLabel);
          setGpsStatusMessage('ดึงตำแหน่งปัจจุบันจาก GPS เรียบร้อยแล้ว (สามารถลบหรือเปลี่ยนได้)');
        } catch {
          const fallbackLabel = `พิกัดปัจจุบัน (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
          onChange(fallbackLabel);
          setGpsStatusMessage('ระบุพิกัด GPS ปัจจุบันแล้ว — เลือกสถานที่ใกล้เคียงด้านล่างหรือลบออกได้');
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatusMessage(
            'ไม่ได้รับสิทธิ์เข้าถึงตำแหน่ง GPS — คุณสามารถค้นหาสถานที่เองหรือเว้นว่างไว้ได้'
          );
        } else {
          setGpsStatusMessage('ไม่สามารถดึงพิกัด GPS ได้ในขณะนี้ — สามารถพิมพ์ค้นหาหรือเว้นว่างไว้ได้');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  const queryLower = value.trim().toLowerCase();
  const filteredCurated: PlaceSuggestion[] = CURATED_PLACES.filter(
    (p) =>
      !queryLower ||
      p.label.toLowerCase().includes(queryLower) ||
      p.sublabel.toLowerCase().includes(queryLower)
  )
    .slice(0, 5)
    .map((p, idx) => ({
      id: `curated-${idx}`,
      label: p.label,
      sublabel: p.sublabel,
      source: 'nearby',
    }));

  // Deduplicate combined suggestions cleanly
  const combinedSuggestions: PlaceSuggestion[] = [];
  const seenLabels = new Set<string>();
  const pushUnique = (list: PlaceSuggestion[]) => {
    for (const item of list) {
      const key = item.label.trim().toLowerCase();
      if (!seenLabels.has(key)) {
        seenLabels.add(key);
        combinedSuggestions.push(item);
      }
    }
  };
  if (queryLower.length >= 2) {
    pushUnique(remoteResults);
    pushUnique(filteredCurated);
  } else {
    pushUnique(nearbyPlaces);
    pushUnique(filteredCurated);
  }

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-[#1B4332]">{label}</label>
          <span className="text-[10.5px] font-medium text-[#5C7468]">เว้นว่างได้เพื่อความเป็นส่วนตัว</span>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <div className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] focus-within:border-[#D4AF37] min-w-0">
          <MapPin className="w-3.5 h-3.5 text-[#C49B33] shrink-0" />
          <input
            type="text"
            value={value}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              onChange(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder="ระบุสถานที่ (ไม่บังคับ — เว้นว่างได้)"
            aria-label="ระบุสถานที่ (ไม่บังคับ)"
            className="flex-1 min-w-0 bg-transparent text-xs text-[#1B4332] placeholder:text-[#6B8075] focus:outline-none"
          />
          {value.trim().length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setGpsStatusMessage(null);
              }}
              aria-label="ลบสถานที่ออก"
              title="ลบสถานที่ออก"
              className="w-5 h-5 rounded-full hover:bg-white text-[#5C7468] hover:text-[#B42318] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Real GPS Current Location Trigger */}
        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={isLocating}
          title="ใช้ตำแหน่งปัจจุบันจาก GPS"
          aria-label="ใช้ตำแหน่งปัจจุบันจาก GPS"
          className="min-h-[34px] px-2.5 rounded-xl bg-[#FDF2F4] hover:bg-[#F8E2E7] border border-[#D4AF37]/65 text-[11px] font-bold text-[#1B4332] inline-flex items-center gap-1 transition-colors disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isLocating ? (
            <Loader2 className="w-3.5 h-3.5 text-[#C49B33] animate-spin" />
          ) : (
            <LocateFixed className="w-3.5 h-3.5 text-[#C49B33]" />
          )}
          <span>{isLocating ? 'กำลังหาพิกัด...' : 'GPS'}</span>
        </button>
      </div>

      {gpsStatusMessage && (
        <p className="text-[11px] font-medium text-[#4C6B5D] leading-snug">{gpsStatusMessage}</p>
      )}

      {/* Smart Place Search & Nearby Suggestions Popover */}
      {dropdownOpen && (
        <div className="relative z-20 rounded-2xl bg-white border border-[#D4AF37]/60 shadow-lg overflow-hidden">
          <div className="px-3 py-1.5 bg-[#FDF2F4] border-b border-[#F1DCE1] flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#4C6B5D]">
            <span className="inline-flex items-center gap-1">
              <Search className="w-3 h-3 text-[#C49B33]" />
              <span>
                {isSearchingRemote
                  ? 'กำลังค้นหาสถานที่...'
                  : queryLower.length >= 2
                    ? 'ผลการค้นหาสถานที่'
                    : nearbyPlaces.length > 0
                      ? 'สถานที่ใกล้ตำแหน่งของคุณ'
                      : 'สถานที่ยอดนิยม / แนะนำ'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setDropdownOpen(false);
              }}
              className="text-[#8C6A1B] hover:underline cursor-pointer"
            >
              ไม่ระบุสถานที่
            </button>
          </div>

          <div className="max-h-[168px] overflow-y-auto divide-y divide-[#F6E6EA]">
            {combinedSuggestions.map((place) => (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  onChange(place.label);
                  setDropdownOpen(false);
                }}
                className="w-full px-3 py-2 hover:bg-[#FDF2F4] text-left flex items-start gap-2 transition-colors cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#C49B33] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1B4332] truncate">{place.label}</p>
                  {place.sublabel && (
                    <p className="text-[10.5px] text-[#5C7468] truncate">{place.sublabel}</p>
                  )}
                </div>
              </button>
            ))}

            {combinedSuggestions.length === 0 && !isSearchingRemote && (
              <div className="px-3 py-2.5 text-[11px] text-[#5C7468]">
                ใช้ชื่อสถานที่ที่คุณพิมพ์ “{value.trim()}” หรือกดปิดเพื่อเลือกใช้ทันที
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
