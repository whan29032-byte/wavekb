import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

const read = (path) => fs.readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Next homepage reads the managed X and Discord directory without demo records", async () => {
  const [page, repository] = await Promise.all([read("apps/web/src/app/page.tsx"), read("apps/web/src/lib/directory/server-repository.ts")]);
  assert.match(page, /listPublicDirectory/);
  assert.match(page, /X 波浪理论研究者/);
  assert.match(page, /Discord 波浪理论社区/);
  assert.doesNotMatch(page, /Elliott Wave Forecast|fallbackResources/);
  assert.match(repository, /\/api\/directory/);
  assert.match(repository, /cache: "no-store"/);
});

test("Next homepage exposes core research links outside the directory fetch boundary", async () => {
  const [page, scenes, community, postLink, navigation, search] = await Promise.all([
    read("apps/web/src/app/page.tsx"),
    read("apps/web/src/components/home-feature-scenes.tsx"),
    read("apps/web/src/components/home-community.tsx"),
    read("apps/web/src/components/home-post-link.tsx"),
    read("apps/web/src/components/landing-navigation.tsx"),
    read("apps/web/src/components/home-search.tsx"),
  ]);
  assert.match(navigation, /href="#home-community"/);
  assert.match(community, /id="home-community"/);
  assert.match(community, /<StartPost\b/);
  assert.match(community, /<HomePostLink\b[\s\S]*?<BoardLinks posting/);
  assert.match(postLink, /href="\/community\/idea_sharing\/new"/);
  assert.match(page, /<HomeSearchLink>/);
  assert.match(search, /href="\/knowledge#knowledge-search"/);
  assert.match(scenes, /href="\/community\/question_answers\/new"/);
  assert.match(page, /<Suspense\b[\s\S]*?<PublicDirectory\s*\/>\s*<\/Suspense>/);
  const home = page.slice(page.indexOf("function HomePage()"));
  assert.doesNotMatch(home, /await\s+(?:listPublicDirectory|listRecentPublishedPosts)\(/);
  assert.match(home, /<HomeFeatureScenes\s+guest=\{!user\}/);
});

test("knowledge images and extension books are locally published and audited", async () => {
  const [page, books, detail, readingModel, viewer, sync, audit, library, bookCatalog] = await Promise.all([
    read("apps/web/src/app/knowledge/[id]/page.tsx"),
    read("apps/web/src/app/knowledge/books/page.tsx"),
    read("apps/web/src/app/knowledge/books/[id]/page.tsx"),
    read("apps/web/src/lib/knowledge/book-reading.ts"),
    read("apps/web/src/components/knowledge-image-viewer.tsx"),
    read("apps/web/scripts/sync-legacy-assets.mjs"),
    read("apps/web/scripts/check-knowledge-assets.mjs"),
    read("knowledge/source/library.json"),
    read("apps/web/src/lib/knowledge/book-catalog.ts"),
  ]);
  assert.match(page, /NEXT_PUBLIC_KNOWLEDGE_ASSET_BASE_URL/);
  assert.doesNotMatch(page, /legacySiteUrl/);
  assert.match(viewer, /Escape/);
  assert.match(viewer, /onPointerMove/);
  assert.match(viewer, /MagnifyingGlassPlus/);
  for (const directory of ["source-pages", "figures", "figures-v10", "books"]) assert.match(sync, new RegExp(directory));
  assert.match(audit, /Missing .* referenced knowledge assets/);
  assert.match(audit, /content-type/);
  assert.match(audit, /application\/pdf/);
  assert.match(books, /知识库图书/);
  assert.match(books, /getKnowledgeBookCatalog\(data\)/);
  assert.match(bookCatalog, /第\s*10\s*版补充与版本对照/);
  assert.match(detail, /buildBookReadingModel/);
  assert.match(detail, /model\.hero\.primaryLabel/);
  assert.match(readingModel, /开始网页阅读/);
  assert.match(readingModel, /text_pages/);
  assert.match(detail, /noopener noreferrer/);
  const catalog = JSON.parse(library);
  assert.deepEqual(catalog.books.map((book) => book.id), ["elliott-wave-natural-law", "chan-theory-complete", "elliott-wave-principle-eleventh-edition"]);
  assert.equal(catalog.books.filter((book) => book.role === "core").length, 1);
  const original = catalog.books.find((book) => book.role === "core");
  assert.equal(original.id, "elliott-wave-principle-eleventh-edition");
  assert.equal(original.source_kind, "original_pdf");
  assert.equal(original.edition, 11);
  assert.equal(original.pdf_pages, 321);
  assert.ok(catalog.books.every((book) => book.pdf_path.startsWith("assets/books/") && book.sha256.length === 64));
});

test("root-mounted messenger preserves real-data friend and independent chat state", async () => {
  const [layout, desktop, drag, css, profileActions] = await Promise.all([
    read("apps/web/src/app/layout.tsx"),
    read("apps/web/src/components/social-desktop.tsx"),
    read("apps/web/src/hooks/use-floating-window-drag.ts"),
    read("apps/web/src/components/social-desktop.module.css"),
    read("apps/web/src/components/member-profile-actions.tsx"),
  ]);
  assert.match(layout, /<SocialDesktop/);
  // Presence ownership now has behavioral coverage with both real components
  // mounted in apps/web/src/components/friends-presence.test.tsx.
  for (const contract of ["readFriends", "runFriendAction", "list_my_mentor_access", "list_my_mentor_students", "list_my_mentor_payment_claims", "send_direct_message", "mark_conversation_read_v1"]) assert.match(desktop, new RegExp(contract));
  assert.match(desktop, /搜索好友或 UID/);
  assert.match(desktop, /clampPanelCoordinates/);
  assert.match(desktop, /paste/);
  assert.match(desktop, /drop/);
  assert.match(desktop, /staged/);
  assert.match(desktop, /useFloatingWindowDrag/);
  for (const lifecycle of ["pointerup", "pointercancel", "lostpointercapture", "blur", "visibilitychange"]) assert.match(drag.toLowerCase(), new RegExp(lifecycle));
  assert.match(drag, /setPointerCapture/);
  assert.match(drag, /isInteractiveDragTarget/);
  assert.match(css, /width:304px/);
  assert.match(css, /resize:both/);
  assert.match(css, /data-autohidden/);
  assert.match(profileActions, /wavekb:open-chat/);
  assert.match(profileActions, /wavekb:open-friends/);
  assert.match(desktop, /完整管理 →/);
});

test("public member profiles are anonymous-readable while social actions still require login", async () => {
  const [page, repository, actions] = await Promise.all([
    read("apps/web/src/app/member/[uid]/page.tsx"),
    read("apps/web/src/lib/member/server-repository.ts"),
    read("apps/web/src/components/member-profile-actions.tsx"),
  ]);
  assert.match(page, /getOptionalActiveMember/);
  assert.doesNotMatch(page, /requireActiveMember/);
  assert.match(repository, /get_public_profiles/);
  assert.match(repository, /get_public_post_profiles/);
  assert.match(repository, /\.eq\("public_uid", uid\)/);
  assert.doesNotMatch(repository.slice(repository.indexOf("getMemberProfileByUid"), repository.indexOf("getMyProfile")), /email|points|private_entries|auth\.users/);
  assert.match(actions, /login\?next=/);
});

test("production code deployment checks schema read-only and never applies database migrations", async () => {
  const workflow = await read(".github/workflows/deploy-next-production.yml");
  assert.match(workflow, /node scripts\/deploy-preflight\.mjs/);
  assert.doesNotMatch(workflow, /SUPABASE_DB_URL|psql|Apply production database migrations/);
  assert.match(workflow, /DEPLOYMENT_VERSION/);
  assert.match(workflow, /posting_required == 'true'/);
  assert.match(workflow, /rollback/);
});

test("friendship reader migration advances the production schema marker", async () => {
  const migration = await read("supabase/migrations/202608210002_friendships_v2.sql");
  assert.match(migration, /create or replace function public\.list_my_friendships_v2\(\)/);
  assert.match(migration, /security definer/);
  assert.match(migration, /auth\.uid\(\) is not null/);
  assert.match(migration, /select '202608210002'::text/);
  assert.match(migration, /grant execute on function public\.wavekb_schema_version\(\) to anon, authenticated/);
});

test("floating friends stay on the profile while complete management uses one protected server boundary", async () => {
  const [page, directory, route, clientApi, loginRoute, accountNavigation, actions, acceptance] = await Promise.all([
    read("apps/web/src/app/friends/page.tsx"),
    read("apps/web/src/components/friend-directory.tsx"),
    read("apps/web/src/app/api/member/friends/route.ts"),
    read("apps/web/src/lib/member/friends-api-client.ts"),
    read("apps/web/src/app/api/auth/login/route.ts"),
    read("apps/web/src/components/account-navigation.tsx"),
    read("apps/web/src/components/member-profile-actions.tsx"),
    read("apps/web/e2e/member-shell.acceptance.spec.ts"),
  ]);
  assert.doesNotMatch(page, /requireActiveMember|listFriendships/);
  assert.match(page, /<FriendDirectory/);
  assert.match(directory, /readFriends\(\)/);
  assert.match(directory, /router\.replace\("\/login\?next=%2Ffriends"\)/);
  assert.match(clientApi, /fetch\(endpoint/);
  assert.match(clientApi, /method: "POST"/);
  assert.match(route, /client\.auth\.getUser\(\)/);
  assert.match(route, /loadFriendships\(client\)/);
  for (const rpc of ["send_friend_request", "respond_friend_request", "open_direct_conversation", "search_profile_by_uid"]) assert.match(route, new RegExp(rpc));
  for (const field of ["route", "rpc", "status", "code", "message", "details", "hint", "authCookieCount"]) assert.match(route, new RegExp(field));
  assert.match(loginRoute, /response\.cookies\.set/);
  assert.match(loginRoute, /return response/);
  assert.match(accountNavigation, /client\.auth\.getSession\(\)/);
  assert.match(actions, /wavekb:open-friends/);
  assert.doesNotMatch(actions.slice(actions.indexOf("if (actorId === profileId)"), actions.indexOf("async function toggleFollow")), /href="\/friends"/);
  assert.match(acceptance, /configure\(\{ retries: 0 \}\)/);
  assert.match(acceptance, /profileUrl/);
  assert.match(acceptance, /完整管理/);
  assert.match(acceptance, /data-load-state", "ready"/);
  assert.match(acceptance, /page\.reload\(\)/);
  assert.match(acceptance, /secondPayload\.count/);
});

test("unified nameplates and semantic theme tokens cover migrated Next surfaces", async () => {
  const [plate, css, layout] = await Promise.all([read("apps/web/src/components/nameplate.tsx"), read("apps/web/src/app/globals.css"), read("apps/web/src/app/layout.tsx")]);
  for (const style of ["premium", "blackgold", "platinum", "purplegold", "rainbow", "newyear"]) assert.match(css, new RegExp(`data-nameplate=\\"${style}\\"`));
  assert.doesNotMatch(plate, /identity-drive-wave/);
  assert.doesNotMatch(css, /identity-drive-wave|blackgold-motive-wave\.svg/);
  for (const token of ["--background", "--surface-raised", "--sidebar", "--popover", "--foreground", "--muted-foreground", "--border", "--input", "--primary-hover", "--primary-selected", "--destructive", "--shadow-floating"]) assert.match(css, new RegExp(token));
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /identity-border-flow/);
  assert.match(css, /identity-shine/);
  assert.match(css, /\.identity-avatar-frame\)\[data-nameplate=/);
  assert.match(layout, /APPEARANCE_BOOTSTRAP/);
  assert.match(await read("apps/web/src/lib/appearance-bootstrap.ts"), /APPEARANCE_STORAGE_KEY/);
  assert.match(await read("apps/web/src/lib/appearance.ts"), /wavekb:appearance:v1/);
});

test("the production member page uses the compact cross-cover profile hero", async () => {
  const [page, css, actions] = await Promise.all([
    read("apps/web/src/app/member/[uid]/page.tsx"),
    read("apps/web/src/app/globals.css"),
    read("apps/web/src/components/member-profile-actions.tsx"),
  ]);
  const view = await read("apps/web/src/components/member-profile-view.tsx");
  const card = await read("apps/web/src/components/profile-card.tsx");
  assert.match(page, /<MemberProfileView /);
  assert.match(view, /<ProfileCard /);
  assert.match(view, /<MemberProfileActions /);
  for (const marker of ["data-profile-hero", "data-profile-cover", "data-profile-avatar", "data-profile-identity", "data-profile-actions"]) assert.match(card, new RegExp(marker));
  assert.match(css, /\.profile-hero-cover \{ height: 12\.5rem/);
  assert.match(css, /\.identity-avatar-frame\[data-size="large"\] \{ --avatar-size: 7rem/);
  const ownActions = actions.slice(actions.indexOf("if (actorId === profileId)"), actions.indexOf("async function toggleFollow"));
  assert.match(ownActions, /编辑资料[\s\S]*?我的好友[\s\S]*?交易工作台/);
  assert.doesNotMatch(ownActions, /积分商城|href="\/rewards"/);
});

test("research posts use reusable media, lightbox and immutable server-timed timeline infrastructure", async () => {
  const [page, reading, composer, media, mediaParser, lightbox, timeline, repository, migration] = await Promise.all([
    read("apps/web/src/app/community/post/[id]/page.tsx"),
    read("apps/web/src/components/post-reading.tsx"),
    read("apps/web/src/components/post-composer.tsx"),
    read("apps/web/src/components/research-media.tsx"),
    read("apps/web/src/lib/community/external-media.ts"),
    read("apps/web/src/components/research-lightbox.tsx"),
    read("apps/web/src/components/research-timeline.tsx"),
    read("apps/web/src/lib/community/client-repository.ts"),
    read("supabase/migrations/202608210001_research_timelines_media.sql"),
  ]);
  assert.match(page, /<PostReading\b/);
  assert.match(page, /<ResearchMedia\b/);
  for (const component of ["ResearchAuthor", "ResearchBody", "ResearchLightbox", "ResearchTimeline"]) assert.match(reading, new RegExp("<" + component + "\\b"));
  assert.match(composer, /MAX_EXTERNAL_REFERENCES/);
  assert.match(composer, /id="post-media-title"[\s\S]*?>外部链接<\/h2>/);
  assert.match(composer, /id="post-media-fields" hidden=\{!showReferences\}/);
  assert.match(composer, /aria-expanded=\{showReferences\}/);
  assert.match(mediaParser, /youtube-nocookie/);
  assert.match(media, /platform\.twitter\.com\/widgets\.js/);
  assert.match(media, /noopener noreferrer/);
  assert.match(lightbox, /Escape/);
  assert.match(lightbox, /ArrowLeft/);
  assert.match(lightbox, /MagnifyingGlassPlus/);
  assert.match(timeline, /ResearchTimelineComposer/);
  assert.match(repository, /append_research_timeline_node/);
  assert.match(migration, /create table if not exists public\.research_timeline_nodes/);
  assert.match(migration, /subject_type in \('post', 'private_entry'\)/);
  assert.match(migration, /created_at timestamptz not null default now\(\)/);
  assert.match(migration, /security definer/);
  assert.match(migration, /authors add references to their posts/);
  assert.doesNotMatch(migration.slice(migration.indexOf("create or replace function public.append_research_timeline_node")), /p_created_at/);
});

test("user points are managed with users rather than the reward catalog page", async () => {
  const [users, rewards] = await Promise.all([read("apps/web/src/app/admin/users/page.tsx"), read("apps/web/src/app/admin/rewards/page.tsx")]);
  assert.match(users, /AdminUserRewards/);
  assert.match(rewards, /用户积分调整已经归入/);
});

test("the tools directory preserves rewards and leaderboard while the top menu stays focused", async () => {
  const [header, navigation, account, actions, tools] = await Promise.all([
    read("apps/web/src/components/site-header.tsx"),
    read("apps/web/src/components/academy-navigation.ts"),
    read("apps/web/src/components/account-navigation.tsx"),
    read("apps/web/src/components/member-profile-actions.tsx"),
    read("apps/web/src/app/tools/page.tsx"),
  ]);
  assert.match(header, /<SiteNavigation \/>/);
  assert.doesNotMatch(header, /href="\/workbench"/);
  assert.match(tools, /href: "\/rewards"[\s\S]*?title: "积分商城"/);
  assert.match(tools, /href: "\/leaderboard"[\s\S]*?title: "交易收益榜"/);
  assert.match(tools, /href: "\/workbench"[\s\S]*?title: "交易工作台"/);
  assert.doesNotMatch(navigation, /href: "\/workbench"/);
  assert.doesNotMatch(account, /href="\/(?:rewards|workbench)"/);
  const ownActions = actions.slice(actions.indexOf("if (actorId === profileId)"), actions.indexOf("async function toggleFollow"));
  assert.match(ownActions, /编辑资料[\s\S]*?我的好友[\s\S]*?交易工作台/);
  assert.doesNotMatch(ownActions, /href="\/rewards"|积分商城/);
  assert.match(ownActions, /data-owner-actions[\s\S]*?flex-wrap/);
  assert.doesNotMatch(ownActions, /开通 \/ 管理 VIP|href="\/membership"/);
});

test("post deletion is owner-scoped through the authenticated service gateway", async () => {
  const [client, route, server, gateway] = await Promise.all([
    read("apps/web/src/lib/community/client-repository.ts"),
    read("apps/web/src/app/api/community/posts/[id]/delete/route.ts"),
    read("ai-gateway/src/server.ts"),
    read("ai-gateway/src/routes/gateway-api.ts"),
  ]);
  assert.match(client, /\/api\/community\/posts\/\$\{encodeURIComponent\(post\.id\)\}\/delete/);
  assert.doesNotMatch(client.slice(client.indexOf("export async function deletePost"), client.indexOf("export async function addPostComment")), /from\("posts"\)\.delete/);
  assert.match(route, /client\.auth\.getUser\(\)/);
  assert.match(route, /gatewayRequestOrigin/);
  assert.match(server, /deleteOwnPost/);
  const deletion = gateway.slice(gateway.indexOf("async deleteOwnPost"), gateway.indexOf("async dashboard"));
  assert.match(deletion, /author_id=eq\.\$\{encodedActorId\}/);
  assert.match(deletion, /method: "DELETE"/);
  assert.match(deletion, /return=representation/);
  assert.doesNotMatch(deletion, /delete.*profiles|auth\.users/i);
});
