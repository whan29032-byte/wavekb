"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notifyIdentityChanged, subscribeIdentityChanges } from "@/lib/member/identity-events";
import { Check, ImageSquare, UploadSimple } from "@phosphor-icons/react";
import type { EditableMemberProfile } from "@wavekb/domain";
import { IdentityPreview } from "@/components/nameplate";
import { personalCenterPath } from "@/lib/member/personal-center-path";
import { coverOptions, ProfileCard } from "./profile-card";
import styles from "./profile-editor.module.css";
import { splitProfileTags, validateMemberProfile, validateProfileImage } from "@wavekb/domain";
import { Button, Field, FieldMessage, Input, Label, Textarea } from "@wavekb/ui";
import type { NameplateEntitlement } from "@/lib/member/server-repository";
import { createClient } from "@/lib/supabase/client";
import { publicSupabaseConfig } from "@/lib/env";
import { cropAvatarFile, profileImagePathFromPublicUrl } from "@/lib/member/profile-images";
import { isDefiniteDatabaseRejection, isUncertainMutationError, sameJsonValue, UncertainMutationError } from "@/lib/mutation-recovery";

type ProfileErrors = Partial<Record<"displayName" | "bio" | "markets" | "timeframes" | "coverStyle" | "avatar" | "cover" | "form", string>>;

function friendlyError(error: unknown): string {
  if (isUncertainMutationError(error)) return error.message;
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/auth|jwt|permission|row-level/i.test(message)) return "登录状态已失效，请重新登录。";
  if (/storage|upload|fetch|network/i.test(message)) return "图片上传没有完成，请检查网络后重试。";
  return message || "资料没有保存，请稍后重试。";
}

type ProfileEditorProps = { profile: EditableMemberProfile; initialNameplates: NameplateEntitlement[] };

export function ProfileEditor(props: ProfileEditorProps) {
  return <ProfileEditorForm key={props.profile.id} {...props} />;
}

function ProfileEditorForm({ profile, initialNameplates }: ProfileEditorProps) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio || "");
  const [markets, setMarkets] = useState(profile.markets.join("、"));
  const [timeframes, setTimeframes] = useState(profile.timeframes.join("、"));
  const [coverStyle, setCoverStyle] = useState(profile.cover_style || "chart-dark");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(profile.avatar_url || "");
  const [coverPreview, setCoverPreview] = useState(profile.cover_url || "");
  const [coverRemoved, setCoverRemoved] = useState(false);
  const router = useRouter();
  const [equipment, setEquipment] = useState({ source: profile.nameplate_style, value: profile.nameplate_style });
  // Refresh only identity state when new server props arrive; never reset unsaved text/images.
  if (equipment.source !== profile.nameplate_style) setEquipment({ source: profile.nameplate_style, value: profile.nameplate_style });
  const equippedStyle = equipment.source === profile.nameplate_style ? equipment.value : profile.nameplate_style;
  const [nameplates, setNameplates] = useState(initialNameplates);
  const [nameplatesSource, setNameplatesSource] = useState(initialNameplates);
  if (nameplatesSource !== initialNameplates) {
    setNameplatesSource(initialNameplates);
    setNameplates(initialNameplates);
  }
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState({ displayName, bio, markets, timeframes, coverStyle });
  const changed = Boolean(avatarFile || coverFile || coverRemoved || displayName !== saved.displayName
    || bio !== saved.bio || markets !== saved.markets || timeframes !== saved.timeframes || coverStyle !== saved.coverStyle);
  const [pending, setPending] = useState(false);
  const [uncertainSave, setUncertainSave] = useState(false);
  const [equipping, setEquipping] = useState<string | null>(null);
  const avatarObjectUrl = useRef("");
  const coverObjectUrl = useRef("");
  const persistedAvatarUrl = useRef(profile.avatar_url);
  const persistedCoverUrl = useRef(profile.cover_url);
  const localIdentityChange = useRef(false);

  useEffect(() => subscribeIdentityChanges((id) => {
    if (id === profile.id && !localIdentityChange.current) router.refresh();
  }), [profile.id, router]);

  function refreshIdentity() {
    localIdentityChange.current = true;
    try { notifyIdentityChanged(profile.id); } finally { localIdentityChange.current = false; }
    router.refresh();
  }

  useEffect(() => () => {
    if (avatarObjectUrl.current) URL.revokeObjectURL(avatarObjectUrl.current);
    if (coverObjectUrl.current) URL.revokeObjectURL(coverObjectUrl.current);
  }, []);

  function markChanged(field: keyof ProfileErrors) {
    if (!uncertainSave) setStatus("");
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function selectImage(event: ChangeEvent<HTMLInputElement>, kind: "avatar" | "cover") {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    const error = validateProfileImage(file, kind === "avatar" ? "头像" : "背景图");
    if (error) {
      setErrors((current) => ({ ...current, [kind]: error }));
      return;
    }
    const objectRef = kind === "avatar" ? avatarObjectUrl : coverObjectUrl;
    if (objectRef.current) URL.revokeObjectURL(objectRef.current);
    objectRef.current = URL.createObjectURL(file);
    markChanged(kind);
    if (kind === "avatar") {
      setAvatarFile(file);
      setAvatarPreview(objectRef.current);
    } else {
      setCoverFile(file);
      setCoverPreview(objectRef.current);
      setCoverRemoved(false);
    }
  }

  function resetImage(kind: "avatar" | "cover") {
    if (kind === "avatar") {
      if (avatarObjectUrl.current) URL.revokeObjectURL(avatarObjectUrl.current);
      avatarObjectUrl.current = "";
      setAvatarFile(null);
      setAvatarPreview(persistedAvatarUrl.current || "");
    } else {
      if (coverObjectUrl.current) URL.revokeObjectURL(coverObjectUrl.current);
      coverObjectUrl.current = "";
      setCoverFile(null);
      setCoverRemoved(false);
      setCoverPreview(persistedCoverUrl.current || "");
    }
    markChanged(kind);
  }

  function removeCover() {
    if (coverObjectUrl.current) URL.revokeObjectURL(coverObjectUrl.current);
    coverObjectUrl.current = "";
    setCoverFile(null);
    setCoverPreview("");
    setCoverRemoved(Boolean(persistedCoverUrl.current));
    markChanged("cover");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uncertainSave || pending || equipping) return;
    const validation = validateMemberProfile({
      displayName,
      bio,
      markets: splitProfileTags(markets),
      timeframes: splitProfileTags(timeframes),
      coverStyle,
    });
    const avatarError = avatarFile ? validateProfileImage(avatarFile, "头像") : null;
    const coverError = coverFile ? validateProfileImage(coverFile, "背景图") : null;
    if (!validation.ok || avatarError || coverError) {
      setErrors({ ...validation.fields, avatar: avatarError || undefined, cover: coverError || undefined });
      const first = Object.keys(validation.fields)[0] || (avatarError ? "avatar" : "cover");
      event.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    setPending(true);
    setErrors({});
    setStatus("正在处理资料。");
    let client: ReturnType<typeof createClient> | undefined;
    const uploadedPaths: string[] = [];
    let cleanupAllowed = true;
    let nextAvatarUrl = persistedAvatarUrl.current;
    let nextCoverUrl = coverRemoved ? null : persistedCoverUrl.current;
    try {
      client = createClient();
      const auth = await client.auth.getUser();
      if (auth.error || auth.data.user?.id !== profile.id) throw new Error("authentication_required");
      const timestamp = Date.now();
      if (avatarFile) {
        setStatus("正在裁切并上传头像。");
        const cropped = await cropAvatarFile(avatarFile);
        const path = `${profile.id}/avatar-${timestamp}.webp`;
        const upload = await client.storage.from("profile-avatars").upload(path, cropped, { contentType: "image/webp", upsert: false });
        if (upload.error) throw upload.error;
        uploadedPaths.push(path);
        nextAvatarUrl = client.storage.from("profile-avatars").getPublicUrl(path).data.publicUrl;
      }
      if (coverFile) {
        setStatus("正在上传个人页背景。");
        const extension = coverFile.type === "image/jpeg" ? "jpg" : coverFile.type === "image/png" ? "png" : "webp";
        const path = `${profile.id}/cover-${timestamp}.${extension}`;
        const upload = await client.storage.from("profile-avatars").upload(path, coverFile, { contentType: coverFile.type, upsert: false });
        if (upload.error) throw upload.error;
        uploadedPaths.push(path);
        nextCoverUrl = client.storage.from("profile-avatars").getPublicUrl(path).data.publicUrl;
      }

      setStatus("正在同步个人名片。");
      cleanupAllowed = false;
      try {
        const result = await client.rpc("update_my_profile_v2", {
          new_display_name: validation.value.displayName,
          new_bio: validation.value.bio,
          new_markets: validation.value.markets,
          new_timeframes: validation.value.timeframes,
          new_avatar_url: nextAvatarUrl || null,
          new_cover_url: nextCoverUrl || null,
          new_cover_style: validation.value.coverStyle,
        });
        if (result.error) throw result.error;
      } catch (writeError) {
        type Snapshot = { id: string; display_name: string; bio: string | null; markets: string[]; timeframes: string[]; avatar_url: string | null; cover_url: string | null; cover_style: string };
        let snapshot: Snapshot | null = null;
        try {
          const read = await client.from("profiles").select("id,display_name,bio,markets,timeframes,avatar_url,cover_url,cover_style").eq("id", profile.id).maybeSingle();
          if (!read.error && read.data?.id === profile.id) snapshot = read.data as Snapshot;
        } catch { /* Unknown save results never authorize deleting uploaded objects. */ }
        const confirmed = snapshot && snapshot.display_name === validation.value.displayName
          && (snapshot.bio ?? "") === validation.value.bio
          && sameJsonValue(snapshot.markets, validation.value.markets)
          && sameJsonValue(snapshot.timeframes, validation.value.timeframes)
          && snapshot.avatar_url === (nextAvatarUrl || null)
          && snapshot.cover_url === (nextCoverUrl || null)
          && snapshot.cover_style === validation.value.coverStyle;
        if (!confirmed) {
          const newUrls = [avatarFile ? nextAvatarUrl : null, coverFile ? nextCoverUrl : null].filter(Boolean);
          const referenced = snapshot && newUrls.some((url) => url === snapshot.avatar_url || url === snapshot.cover_url);
          const referencesKnown = snapshot && (snapshot.avatar_url === null || typeof snapshot.avatar_url === "string")
            && (snapshot.cover_url === null || typeof snapshot.cover_url === "string");
          cleanupAllowed = Boolean(referencesKnown && isDefiniteDatabaseRejection(writeError) && !referenced);
          if (cleanupAllowed) throw writeError;
          throw new UncertainMutationError("资料保存结果尚未确认，已保留新头像、背景图和当前输入。请先刷新个人资料核对保存结果，再继续编辑；不要直接重复提交。");
        }
      }

      const config = publicSupabaseConfig();
      const oldPaths = [
        avatarFile ? profileImagePathFromPublicUrl(persistedAvatarUrl.current, config.url, profile.id) : null,
        (coverRemoved || coverFile) ? profileImagePathFromPublicUrl(persistedCoverUrl.current, config.url, profile.id) : null,
      ].filter((path): path is string => Boolean(path) && !uploadedPaths.includes(path as string));
      if (oldPaths.length) await client.storage.from("profile-avatars").remove(oldPaths).catch(() => undefined);

      persistedAvatarUrl.current = nextAvatarUrl;
      persistedCoverUrl.current = nextCoverUrl;
      setAvatarFile(null);
      setCoverFile(null);
      setCoverRemoved(false);
      setAvatarPreview(nextAvatarUrl || "");
      setCoverPreview(nextCoverUrl || "");
      const normalized = { displayName: validation.value.displayName, bio: validation.value.bio,
        markets: validation.value.markets.join("、"), timeframes: validation.value.timeframes.join("、"), coverStyle };
      setDisplayName(normalized.displayName);
      setBio(normalized.bio);
      setMarkets(normalized.markets);
      setTimeframes(normalized.timeframes);
      setSaved(normalized);
      if (avatarObjectUrl.current) URL.revokeObjectURL(avatarObjectUrl.current);
      if (coverObjectUrl.current) URL.revokeObjectURL(coverObjectUrl.current);
      avatarObjectUrl.current = "";
      coverObjectUrl.current = "";
      setStatus("资料已保存。");
      try { refreshIdentity(); } catch { /* Saving succeeded; navigation/invalidation is optional. */ }
    } catch (error) {
      if (client && cleanupAllowed && uploadedPaths.length) await client.storage.from("profile-avatars").remove(uploadedPaths).catch(() => undefined);
      setUncertainSave(isUncertainMutationError(error));
      setErrors({ form: friendlyError(error) });
      setStatus("");
    } finally {
      setPending(false);
    }
  }

  async function equipNameplate(item: NameplateEntitlement) {
    setEquipping(item.id);
    setStatus("");
    try {
      const result = await createClient().rpc("equip_my_nameplate", { p_entitlement: item.id });
      if (result.error) throw result.error;
      setNameplates((current) => current.map((entry) => ({ ...entry, equipped: entry.id === item.id })));
      setEquipment({ source: profile.nameplate_style, value: item.style });
      setErrors((current) => ({ ...current, form: undefined }));
      refreshIdentity();
      setStatus("身份铭牌已同步。");
    } catch (error) {
      setErrors((current) => ({ ...current, form: friendlyError(error) }));
    } finally {
      setEquipping(null);
    }
  }

  const formProfile = {
    ...profile, cover_style: coverStyle, nameplate_style: equippedStyle,
    avatar_url: avatarPreview || null, cover_url: coverPreview || null,
    display_name: displayName.trim() || "波浪研究者", bio: bio.trim(),
    markets: splitProfileTags(markets), timeframes: splitProfileTags(timeframes),
  };
  const profilePath = personalCenterPath(profile.id, profile);
  const locked = pending || uncertainSave || Boolean(equipping);

  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <div className={styles.grid}>
        <div className={styles.preview}>
          <ProfileCard profile={formProfile} preview />
        </div>
        <section className={styles.fields} aria-labelledby="profile-identity-title">
          <header>
            <h2 id="profile-identity-title" className="type-heading text-xl">身份与研究偏好</h2>
            <p>昵称、签名、关注市场和常用周期会显示在公开主页上。</p>
          </header>
          <Field>
            <div className={styles.line}><Label htmlFor="profile-display-name">昵称</Label><span>{displayName.length}/32</span></div>
            <Input id="profile-display-name" name="displayName" value={displayName} autoComplete="nickname" disabled={locked}
              onChange={(event) => { setDisplayName(event.target.value); markChanged("displayName"); }}
              minLength={2} maxLength={32} aria-invalid={Boolean(errors.displayName)} aria-describedby="nickname-help" />
            {errors.displayName ? <FieldMessage id="nickname-help">{errors.displayName}</FieldMessage> : <p id="nickname-help" className={styles.help}>2 至 32 个字符</p>}
          </Field>
          <Field>
            <div className={styles.line}><Label htmlFor="profile-bio">个性签名</Label><span>{bio.length}/200</span></div>
            <Textarea id="profile-bio" name="bio" value={bio} disabled={locked} onChange={(event) => { setBio(event.target.value); markChanged("bio"); }}
              rows={3} maxLength={200} placeholder="写下你的研究方向或原则" aria-invalid={Boolean(errors.bio)} aria-describedby={errors.bio ? "bio-error" : undefined} />
            {errors.bio ? <FieldMessage id="bio-error">{errors.bio}</FieldMessage> : null}
          </Field>
          <section className={styles.tags} aria-label="研究偏好">
            {(["markets", "timeframes"] as const).map((key) => {
              const isMarket = key === "markets";
              return (
                <Field key={key}>
                  <div className={styles.line}><Label htmlFor={`profile-${key}`}>{isMarket ? "关注市场" : "常用周期"}</Label><span>{formProfile[key].length}/8</span></div>
                  <Input id={`profile-${key}`} name={key} value={isMarket ? markets : timeframes} disabled={locked}
                    onChange={(event) => { (isMarket ? setMarkets : setTimeframes)(event.target.value); markChanged(key); }}
                    placeholder={isMarket ? "加密、黄金、股指" : "日线、4小时、15分钟"}
                    aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : "tags-help"} />
                  {errors[key] ? <FieldMessage id={`${key}-error`}>{errors[key]}</FieldMessage> : null}
                </Field>
              );
            })}
            <p id="tags-help" className={styles.help}>用顿号或逗号分隔，每项最多 8 个，重复项会自动合并。</p>
          </section>
        </section>
        <section className={styles.appearance} aria-labelledby="profile-appearance-title">
          <h2 id="profile-appearance-title" className="type-heading text-lg">头像与背景</h2>
          <div className={styles.uploads}>
            {(["avatar", "cover"] as const).map((kind) => (
              <div key={kind}>
                <label className={styles.upload}>
                  {kind === "avatar" ? <UploadSimple aria-hidden size={18} /> : <ImageSquare aria-hidden size={18} />}
                  {kind === "avatar" ? "更换头像" : "更换背景"}
                  <input type="file" name={kind} id={`profile-${kind}`} aria-label={kind === "avatar" ? "头像" : "个人页背景"}
                    accept="image/jpeg,image/png,image/webp" disabled={locked}
                    onChange={(event) => selectImage(event, kind)} aria-invalid={Boolean(errors[kind])}
                    aria-describedby={errors[kind] ? `${kind}-error` : "image-help"} />
                </label>
                {errors[kind] ? <FieldMessage id={`${kind}-error`} role="alert">{errors[kind]}</FieldMessage> : null}
              </div>
            ))}
          </div>
          <p id="image-help" className={styles.help}>JPG、PNG 或 WebP，单张不超过 5 MiB。头像居中裁切为 512 × 512 像素。</p>
          {avatarFile || coverPreview || coverRemoved ? <div className="flex flex-wrap gap-2">
            {avatarFile && <Button type="button" variant="ghost" disabled={locked} onClick={() => resetImage("avatar")}>撤回头像更换</Button>}
            {coverPreview && <Button type="button" variant="ghost" disabled={locked} onClick={removeCover}>移除背景</Button>}
            {(coverRemoved || coverFile) && <Button type="button" variant="ghost" disabled={locked} onClick={() => resetImage("cover")}>{coverRemoved ? "恢复原背景" : "撤回背景更换"}</Button>}
          </div> : null}
          <fieldset disabled={locked || Boolean(coverPreview)}>
            <legend className="text-sm font-semibold">背景色调</legend>
            {coverPreview ? <p className={styles.help}>移除自定义背景后可以切换色调。</p> : null}
            <div className={styles.options}>
              {coverOptions.map((option) => (
                <button key={option.value} type="button" aria-pressed={coverStyle === option.value}
                  onClick={() => { setCoverStyle(option.value); markChanged("coverStyle"); }}>
                  <span aria-hidden data-tone={option.value}>{coverStyle === option.value && <Check size={14} weight="bold" />}</span>{option.label}
                </button>
              ))}
            </div>
            {errors.coverStyle ? <FieldMessage>{errors.coverStyle}</FieldMessage> : null}
          </fieldset>
        </section>
      </div>
      <footer className={styles.save}>
        <div>
          {errors.form ? <FieldMessage role="alert">{errors.form}</FieldMessage> : null}
          {uncertainSave ? <a href={profilePath} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">在新窗口核对资料，保留当前编辑页</a> : null}
          {!errors.form && <p role="status">{status || (changed ? "有未保存的修改" : "名片实时预览，保存后公开更新。")}</p>}
        </div>
        <div>
          {pending ? null : <Button asChild variant="secondary"><Link href={profilePath}>取消</Link></Button>}
          <Button type="submit" disabled={locked}>{pending ? "正在保存" : "保存资料"}</Button>
        </div>
      </footer>
      <section className="grid gap-4 rounded-xl border bg-surface p-5 md:p-6" aria-labelledby="profile-nameplate-title">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 id="profile-nameplate-title" className="text-xl font-semibold">身份铭牌</h2><p className="mt-1 text-sm text-muted-foreground">佩戴后立即同步到昵称、头像框、好友列表和私聊。</p></div><Button asChild variant="secondary"><Link href="/rewards">前往积分商城</Link></Button></header>
        {nameplates.length ? <div className="grid gap-3 sm:grid-cols-2">{nameplates.map((item) => <article key={item.id} className="grid min-w-0 gap-3 rounded-xl bg-muted p-4"><IdentityPreview style={item.style} profile={profile} /><div className="min-w-0"><strong className="block truncate text-sm">{item.product_name}</strong><span className="text-xs text-muted-foreground">有效至 {new Date(item.expires_at).toLocaleDateString("zh-CN")}</span></div><Button type="button" variant={item.equipped ? "secondary" : "primary"} size="small" disabled={locked || item.equipped || new Date(item.expires_at).getTime() <= Date.now()} onClick={() => equipNameplate(item)}>{new Date(item.expires_at).getTime() <= Date.now() ? "已到期" : item.equipped ? "当前佩戴" : equipping === item.id ? "正在切换" : "佩戴"}</Button></article>)}</div> : <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">目前没有可佩戴的身份铭牌，可以前往积分商城兑换。</div>}
      </section>
    </form>
  );
}
