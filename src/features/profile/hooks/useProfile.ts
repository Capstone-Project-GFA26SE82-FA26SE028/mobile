import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppSelector } from '../../../app/hooks';
import { changePassword, getProfile, updateProfile, uploadProfileAvatar } from '../api/profileApi';

export function useStaffProfile(enabled = true) {
  const user = useAppSelector((state) => state.auth.user);
  const key = ['staff-profile', user?.id];
  const profile = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getProfile(signal),
    enabled: enabled && !!user,
    retry: false,
  });
  return { user, profile, key };
}

export function useProfile() {
  const { user, profile, key } = useStaffProfile();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: updateProfile,
    retry: false,
    onSuccess: (value) => client.setQueryData(key, value),
  });
  const avatar = useMutation({
    mutationFn: ({ file, identity }: { file: FormData; identity: string }) =>
      uploadProfileAvatar(file, identity),
    retry: false,
    onSuccess: async (value) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Awaited<ReturnType<typeof getProfile>>>(key, (current) =>
        current ? { ...current, avatarUrl: value.avatarUrl } : current,
      );
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const password = useMutation({ mutationFn: changePassword, retry: false });
  return { user, profile, save, avatar, password };
}
