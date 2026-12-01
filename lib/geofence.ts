export interface AllowedLocation {
    name: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
}

export interface LocationVerificationResult {
    allowed: boolean;
    distance: number;
    locationName?: string;
    message?: string;
}

// Calculate distance between two GPS coordinates using the Haversine formula (Returns meters)
export function getDistanceFromLatLonInMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Radius of Earth in meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * (Math.PI / 180)) *
        Math.cos(lat2 * (Math.PI / 180)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// Define authorized locations (Church + Test / Home Location)
const ALLOWED_LOCATIONS: AllowedLocation[] = [
    {
        name: "Main Venue (Church)",
        latitude: 6.569404,     // Church latitude
        longitude: 3.374825,    // Church longitude
        radiusMeters: 100,      // 100m radius
    },
    {
        name: "Test Location (My House)",
        latitude: 6.559419,     // House latitude
        longitude: 3.379833,    // House longitude
        radiusMeters: 100,      // 100m radius
    },
];

// Set to true while testing locally, false when pushing to production!
const IS_TESTING_MODE = true;

// Async utility to verify browser geolocation against multiple venue bounds
export async function verifyUserLocation(): Promise<LocationVerificationResult> {
    return new Promise((resolve) => {
        if (IS_TESTING_MODE && process.env.NODE_ENV === 'development') {
            console.log("⚠️ Geofencing Test Mode Active: Bypassing strict GPS checks.");
            resolve({ allowed: true, distance: 0, locationName: "Test Mode Bypass" });
            return;
        }

        if (typeof window === 'undefined' || !navigator.geolocation) {
            resolve({ allowed: false, distance: 0, message: "Geolocation is not supported by your browser." });
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const userLat = position.coords.latitude;
                const userLon = position.coords.longitude;

                let closestDistance = Infinity;
                let matchedLocation: AllowedLocation | null = null;

                for (const loc of ALLOWED_LOCATIONS) {
                    const distance = getDistanceFromLatLonInMeters(userLat, userLon, loc.latitude, loc.longitude);
                    if (distance < closestDistance) {
                        closestDistance = distance;
                    }
                    if (distance <= loc.radiusMeters) {
                        matchedLocation = loc;
                        break;
                    }
                }

                const roundedDistance = Number.isFinite(closestDistance) ? Math.round(closestDistance) : 0;
                const isWithinAnyLocation = matchedLocation !== null;

                resolve({
                    allowed: isWithinAnyLocation,
                    distance: roundedDistance,
                    locationName: matchedLocation?.name,
                    message: isWithinAnyLocation
                        ? undefined
                        : `You are approximately ${roundedDistance}m away from authorized premises.`
                });
            },
            (error) => {
                console.warn("Geolocation error:", error);
                resolve({
                    allowed: false,
                    distance: 0,
                    message: "Location access is required to verify you are on the premises. Please enable location services."
                });
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });
}