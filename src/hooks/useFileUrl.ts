import { useEffect, useState } from "react";
import { userRepo } from "../infra/repositories/userRepo";
import { errorMessage } from "../domain/errors";

interface FileUrlState {
  url: string | null;
  loading: boolean;
  error: string | null;
}

/** 从 IndexedDB 读取图片 Blob 并生成临时 ObjectURL（组件卸载时自动释放） */
export function useFileUrl(fileId: string | null | undefined): FileUrlState {
  const [state, setState] = useState<FileUrlState>({ url: null, loading: Boolean(fileId), error: null });

  useEffect(() => {
    if (!fileId) {
      setState({ url: null, loading: false, error: null });
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ url: null, loading: true, error: null });
    userRepo
      .getFile(fileId)
      .then((file) => {
        if (cancelled) return;
        if (!file) {
          setState({ url: null, loading: false, error: "图片文件不存在" });
          return;
        }
        objectUrl = URL.createObjectURL(file.blob);
        setState({ url: objectUrl, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({ url: null, loading: false, error: errorMessage(error) });
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  return state;
}
