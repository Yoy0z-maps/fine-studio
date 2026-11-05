import AsyncStorage from "@react-native-async-storage/async-storage";
import * as StoreReview from "expo-store-review";
import { Linking } from "react-native";
import { maybeRequestStoreReview, REQUEST_INTERVAL_MS } from "../appReview";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-store-review", () => ({
  isAvailableAsync: jest.fn(),
  requestReview: jest.fn(),
}));

const isAvailableAsync = jest.mocked(StoreReview.isAvailableAsync);
const requestReview = jest.mocked(StoreReview.requestReview);

const COMPLETED_TUNINGS_KEY = "@fine_studio_review_completed_tunings";
const LAST_REQUEST_KEY = "@fine_studio_review_last_requested_at";
const NOW = new Date("2026-11-01T12:00:00Z").getTime();

/** Runs maybeRequestStoreReview() through its 1 s delay. */
async function finishTuning() {
  const done = maybeRequestStoreReview();
  await jest.advanceTimersByTimeAsync(1000);
  await done;
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  await AsyncStorage.clear();
  isAvailableAsync.mockResolvedValue(true);
  requestReview.mockResolvedValue();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("maybeRequestStoreReview", () => {
  test("세 번째 튜닝을 마치면 리뷰를 요청한다", async () => {
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "2");

    await finishTuning();

    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(LAST_REQUEST_KEY)).toBe(String(NOW));
  });

  test("마친 튜닝이 3번 미만이면 요청하지 않는다", async () => {
    await finishTuning();
    await finishTuning();

    expect(requestReview).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(COMPLETED_TUNINGS_KEY)).toBe("2");
  });

  test("마지막 요청 후 60일이 지나지 않았으면 요청하지 않는다", async () => {
    const lastRequestedAt = NOW - REQUEST_INTERVAL_MS + 60_000; // a minute short of 60 days
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "5");
    await AsyncStorage.setItem(LAST_REQUEST_KEY, String(lastRequestedAt));

    await finishTuning();

    expect(requestReview).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(LAST_REQUEST_KEY)).toBe(String(lastRequestedAt));
  });

  test("마지막 요청 후 60일이 지났으면 다시 요청한다", async () => {
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "5");
    await AsyncStorage.setItem(LAST_REQUEST_KEY, String(NOW - REQUEST_INTERVAL_MS));

    await finishTuning();

    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(LAST_REQUEST_KEY)).toBe(String(NOW));
  });

  test("네이티브 리뷰를 쓸 수 없으면 requestReview를 부르지 않아 스토어로 보내지 않는다", async () => {
    isAvailableAsync.mockResolvedValue(false);
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "2");

    await finishTuning();

    expect(requestReview).not.toHaveBeenCalled();
    expect(Linking.openURL).not.toHaveBeenCalled();
    // Not counted as a request, so the 60 days don't start.
    expect(await AsyncStorage.getItem(LAST_REQUEST_KEY)).toBeNull();
  });

  test("요청 시각을 먼저 저장하고 1초 뒤에 팝업을 요청한다", async () => {
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "2");

    const done = maybeRequestStoreReview();
    await jest.advanceTimersByTimeAsync(999);
    expect(await AsyncStorage.getItem(LAST_REQUEST_KEY)).toBe(String(NOW));
    expect(requestReview).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    await done;
    expect(requestReview).toHaveBeenCalledTimes(1);
  });

  test("요청이 실패해도 예외를 던지지 않고 경고만 남긴다", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    requestReview.mockRejectedValue(new Error("unavailable"));
    await AsyncStorage.setItem(COMPLETED_TUNINGS_KEY, "2");

    await expect(finishTuning()).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledWith("Store review request failed:", expect.any(Error));
  });
});
