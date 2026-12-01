import { getServerSession } from 'next-auth';
import { authOptions } from './authOptions';
import { cache } from 'react';

export const getCachedUser = cache(async () => {
  try {
    const session = await getServerSession(authOptions);
    if (session?.user) {
      return session.user; // Trả về NextAuth User ({ id, email, name, accessToken })
    }
  } catch (error) {
    console.error("Lỗi lấy Session:", error);
  }
  
  return null; // Guest mode
});

export const getCachedProfile = cache(async () => {
  const user = await getCachedUser();
  if (!user) return null;

  try {
    const { fetchAPI } = await import('./api');
    return await fetchAPI('/users/me');
  } catch (error) {
    console.error("Lỗi lấy thông tin profile (/users/me):", error);
    return null;
  }
});


