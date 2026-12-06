export interface Profile {
  displayName: string;
  email: string;
}

export interface UserSession {
  user: Profile & { id: string };
  groups: { id: string; name: string }[];
  groupMembers: { groupId: string; userId: string; role: "admin" | "member" }[];
  activeGroupId: string;
}

export function createUserSession(
  profile: Profile,
  groupId: string,
): UserSession {
  const user = {
    displayName: profile.displayName,
    email: profile.email,
    id: crypto.randomUUID(),
  };
  return {
    user,
    groups: [{ id: groupId, name: `${user.displayName}のグループ` }],
    groupMembers: [{ groupId, userId: user.id, role: "admin" }],
    activeGroupId: groupId,
  };
}
