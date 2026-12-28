export type Profile = {
  id: string;
  username: string | null;
  acknowledged_at: string | null;
  role: "admin" | "contributor";
  status: "invited" | "active" | "revoked";
  created_at: string;
};
export type Contributor = Pick<Profile, "id" | "username">;
export type Submission = {
  id: string;
  contributor_id: string;
  photo_date: string;
  description: string;
  image_path: string;
  width: number;
  height: number;
  created_at: string;
  updated_at: string;
  contributor: { username: string };
};
export type Invitation = {
  id: string;
  email: string;
  auth_user_id: string | null;
  created_at: string;
  accepted_at: string | null;
  delivery_error: string | null;
};
