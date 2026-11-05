import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { Linking, Platform } from "react-native";

// Store reviews and feedback: the settings screen's links, and the review prompt that now and then
// follows a finished tuning.

export const APP_STORE_ID = "6758371923";
export const ANDROID_PACKAGE = "com.yoy0zmaps.finestudio";
export const FEEDBACK_URL = "https://www.yoy0z-maps.com/apps/fine-studio/feedback";

// Kept per device rather than per account, so signing out doesn't reset them.
const COMPLETED_TUNINGS_KEY = "@fine_studio_review_completed_tunings";
const LAST_REQUEST_KEY = "@fine_studio_review_last_requested_at";

/** Finished tunings (the app's core action) before the prompt may first show. */
export const MIN_COMPLETED_TUNINGS = 3;
/** The prompt is requested at most once in this long. */
export const REQUEST_INTERVAL_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
const REQUEST_DELAY_MS = 1000; // lets the finished tuning show before the prompt covers it

/** Settings' "Write a review": straight to the store's review page. Rejects if it can't open. */
export function openStoreReviewPage(): Promise<void> {
  // Not StoreReview.requestReview(): iOS shows that prompt at most 3 times a year, so a button
  // could do nothing at all, and Apple recommends a direct link for buttons.
  return Platform.OS === "ios"
    ? openFirstAvailable(
        `itms-apps://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`,
        `https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`
      )
    : openFirstAvailable(
        `market://details?id=${ANDROID_PACKAGE}`,
        `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`
      );
}

/** Settings' "Send feedback". Rejects if the page can't open. */
export async function openFeedbackPage(): Promise<void> {
  await Linking.openURL(FEEDBACK_URL);
}

/** The store app's link, or the web page where there's no store app (e.g. a simulator). */
async function openFirstAvailable(storeAppUrl: string, webUrl: string): Promise<void> {
  try {
    await Linking.openURL(storeAppUrl);
  } catch {
    await Linking.openURL(webUrl);
  }
}

/**
 * Call when a tuning is finished. Counts it, and once MIN_COMPLETED_TUNINGS are done and no prompt
 * was requested in the last 60 days, asks the system for its review prompt a second later. Never
 * throws (failures are only logged), so callers just fire and forget it.
 */
export async function maybeRequestStoreReview(): Promise<void> {
  try {
    const completed = (await readNumber(COMPLETED_TUNINGS_KEY)) + 1;
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, String(completed));
    if (completed < MIN_COMPLETED_TUNINGS) return;
    if (Date.now() - (await readNumber(LAST_REQUEST_KEY)) < REQUEST_INTERVAL_MS) return;

    // Without the native prompt, requestReview() opens the store page instead, which would throw
    // the user out of the app out of nowhere.
    if (!(await StoreReview.isAvailableAsync())) return;

    // The system decides whether the prompt really shows and doesn't tell, so a request counts as
    // made either way.
    await AsyncStorage.setItem(LAST_REQUEST_KEY, String(Date.now()));
    await new Promise((resolve) => setTimeout(resolve, REQUEST_DELAY_MS));
    await StoreReview.requestReview();
  } catch (error) {
    console.warn("Store review request failed:", error);
  }
}

/** A number saved under `key`; 0 if there's none (or it isn't a number). */
async function readNumber(key: string): Promise<number> {
  return Number(await AsyncStorage.getItem(key)) || 0;
}
