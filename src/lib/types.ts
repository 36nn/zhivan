export interface Profile {
  id: string;
  username: string;
  full_name: string;
  bio: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  requester?: Profile;
  addressee?: Profile;
}

export interface CommentItem {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  author?: Profile;
}

export interface PostItem {
  id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  visibility: "public" | "friends";
  created_at: string;
  author: Profile;
  likes: { user_id: string }[];
  comments: CommentItem[];
}

export interface MessageItem {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  read_at: string | null;
  created_at: string;
}
