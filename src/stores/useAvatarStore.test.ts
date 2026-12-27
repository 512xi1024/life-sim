import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR } from "../assets/avatarArt";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { expectAppError } from "../test/helpers";
import { useAvatarStore } from "./useAvatarStore";

describe("useAvatarStore：整套造型保存（换装页「保存」）", () => {
  it("未拥有部件时保存被拒绝，存档与当前造型都不变", async () => {
    useAvatarStore.setState({ config: DEFAULT_AVATAR, ready: false });
    await useAvatarStore.getState().init();

    await expectAppError(
      useAvatarStore.getState().save({ ...DEFAULT_AVATAR, hairStyle: "art_hair_2" }),
      "VALIDATION_ERROR",
    );
    expect(useAvatarStore.getState().config.hairStyle).toBe("art_hair_5");
    expect(await userRepo.getSetting(SETTING_KEYS.avatar)).toBeUndefined();
  });

  it("拥有全部部件后整套保存生效，重新 init 能读回同一套造型", async () => {
    await userRepo.setSetting(SETTING_KEYS.wardrobeOwned, ["w_art_hair_2", "w_art_face_2"]);
    useAvatarStore.setState({ config: DEFAULT_AVATAR, ready: false });
    await useAvatarStore.getState().init();

    const next = {
      ...DEFAULT_AVATAR,
      hairStyle: "art_hair_2",
      face: "art_face_2",
    };
    await useAvatarStore.getState().save(next);
    expect(useAvatarStore.getState().config).toMatchObject({
      hairStyle: "art_hair_2",
      face: "art_face_2",
    });
    expect(await userRepo.getSetting(SETTING_KEYS.avatar)).toMatchObject({
      hairStyle: "art_hair_2",
      face: "art_face_2",
    });

    useAvatarStore.setState({ config: DEFAULT_AVATAR, ready: false });
    await useAvatarStore.getState().init();
    expect(useAvatarStore.getState().config).toMatchObject({
      hairStyle: "art_hair_2",
      face: "art_face_2",
    });
  });
});
