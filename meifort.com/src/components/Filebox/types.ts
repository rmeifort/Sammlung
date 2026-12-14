// Datentypen der Filebox (Tabellen filebox_folders, filebox_files, filebox_shares)

export interface FileboxFolder {
  id: string;
  name: string;
  parent_id: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface FileboxFile {
  id: string;
  name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  folder_id: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  last_accessed_at?: string | null;
  url?: string;
}

export interface FileboxShare {
  id: string;
  item_type: 'file' | 'folder';
  item_id: string;
  owner_id: string;
  shared_with_id: string;
  permission: 'read' | 'write' | 'admin';
  can_reshare: boolean;
  created_at: string;
  shared_with_email?: string;
}

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
}

// Recursive Folder Tree Node Component
