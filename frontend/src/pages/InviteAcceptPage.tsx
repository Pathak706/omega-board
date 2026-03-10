import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, CheckCircle, XCircle, UserPlus } from 'lucide-react';
import { api } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface InviteDetails {
  id: string;
  email: string;
  role: string;
  workspace?: {
    id: string;
    name: string;
  };
  invitedBy: {
    firstName: string;
    lastName: string;
  };
  expiresAt: string;
  status: string;
}

export function InviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuthStore();
  
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (token) {
      fetchInviteDetails();
    }
  }, [token]);

  const fetchInviteDetails = async () => {
    try {
      const response = await api.get(`/invites/${token}`);
      setInvite(response.data?.data?.invite);
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Invalid or expired invitation';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async () => {
    if (!isAuthenticated) {
      // Store invite token and redirect to login (Azure AD SSO)
      localStorage.setItem('pendingInviteToken', token || '');
      navigate(`/login?invite=${token}`);
      return;
    }

    setAccepting(true);
    try {
      await api.post(`/invites/${token}/accept`);
      setSuccess(true);
      
      // Redirect to workspace or dashboard after 2 seconds
      setTimeout(() => {
        if (invite?.workspace?.id) {
          navigate(`/workspace/${invite.workspace.id}`);
        } else {
          navigate('/dashboard');
        }
      }, 2000);
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to accept invitation';
      setError(message);
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
            <XCircle className="w-8 h-8 text-red-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Invalid Invitation</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => navigate('/login')}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome to the Team!</h1>
          <p className="text-gray-600 mb-4">
            You've successfully joined {invite?.workspace?.name || 'OmegaBoard'}.
          </p>
          <p className="text-sm text-gray-500">Redirecting you now...</p>
        </div>
      </div>
    );
  }

  const isExpired = invite && new Date(invite.expiresAt) < new Date();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 p-4">
      <div className="max-w-md w-full bg-white rounded-xl shadow-lg overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-8 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-white/20 rounded-xl flex items-center justify-center">
            <UserPlus className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">You're Invited!</h1>
        </div>

        {/* Content */}
        <div className="p-8">
          {isExpired ? (
            <div className="text-center">
              <p className="text-red-600 font-medium mb-4">This invitation has expired.</p>
              <p className="text-gray-600 text-sm">
                Please contact the person who invited you to get a new invitation.
              </p>
            </div>
          ) : (
            <>
              <p className="text-gray-600 mb-6 text-center">
                <strong>{invite?.invitedBy.firstName} {invite?.invitedBy.lastName}</strong> has invited you to join
                {invite?.workspace ? (
                  <> the <strong>{invite.workspace.name}</strong> workspace</>
                ) : (
                  <> <strong>ProjectHub</strong></>
                )}
                {' '}as a <span className="text-blue-600 font-medium">{invite?.role}</span>.
              </p>

              {!isAuthenticated && (
                <div className="bg-blue-50 rounded-lg p-4 mb-6">
                  <p className="text-sm text-blue-800">
                    <strong>Note:</strong> You'll need to create an account or sign in to accept this invitation.
                  </p>
                </div>
              )}

              {isAuthenticated && user?.email !== invite?.email && (
                <div className="bg-amber-50 rounded-lg p-4 mb-6">
                  <p className="text-sm text-amber-800">
                    <strong>Note:</strong> You're signed in as <strong>{user?.email}</strong>, but this invitation was sent to <strong>{invite?.email}</strong>.
                  </p>
                </div>
              )}

              <button
                onClick={handleAccept}
                disabled={accepting}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-medium rounded-lg hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {accepting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Accepting...
                  </>
                ) : isAuthenticated ? (
                  'Accept Invitation'
                ) : (
                  'Create Account & Accept'
                )}
              </button>

              {!isAuthenticated && (
                <p className="text-center text-sm text-gray-500 mt-4">
                  Already have an account?{' '}
                  <button
                    onClick={() => navigate(`/login?redirect=/invite/${token}`)}
                    className="text-blue-600 hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              )}

              <p className="text-center text-xs text-gray-400 mt-6">
                Expires: {new Date(invite?.expiresAt || '').toLocaleDateString()}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
