/**
 * Auth Callback Page
 * Handles OAuth redirects (Azure AD SSO) and sets auth tokens
 */

import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { api } from '../services/api';

export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setAuth = useAuthStore((state) => state.setAuth);

  useEffect(() => {
    const accessToken = searchParams.get('accessToken');
    const refreshToken = searchParams.get('refreshToken');
    const redirect = searchParams.get('redirect') || '/dashboard';
    const error = searchParams.get('error');

    if (error) {
      toast.error(decodeURIComponent(error));
      navigate('/login');
      return;
    }

    if (accessToken && refreshToken) {
      // Store refresh token as both cookie and localStorage for redundancy
      // Cookie is needed for backend refresh endpoint, localStorage as backup
      document.cookie = `refreshToken=${refreshToken}; path=/; max-age=${7 * 24 * 60 * 60}; SameSite=Lax`;
      localStorage.setItem('refreshToken', refreshToken);
      
      // Fetch user profile with the new token
      api.get('/auth/me', {
        headers: { Authorization: `Bearer ${accessToken}` }
      })
        .then(response => {
          console.log('[AuthCallback] Full /auth/me response:', response.data);
          const user = response.data?.data?.user;
          console.log('[AuthCallback] Extracted user:', user);
          console.log('[AuthCallback] User isAdmin:', user?.isAdmin);
          if (user) {
            setAuth(user, accessToken);
            console.log('[AuthCallback] Auth set in store with user:', user);
            toast.success('Welcome!');
            navigate(redirect);
          } else {
            throw new Error('Failed to get user profile');
          }
        })
        .catch(() => {
          toast.error('Authentication failed');
          navigate('/login');
        });
    } else {
      navigate('/login');
    }
  }, [searchParams, navigate, setAuth]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
        <p className="mt-4 text-gray-600">Completing sign in...</p>
      </div>
    </div>
  );
}
