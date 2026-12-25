import { runTask } from 'expo-server';
import { auth } from '@/server/auth';

const handler = (request: Request) => {
  const response = auth.handler(request);
  // Finishes even if the page is closed or reloaded halfway, so nobody is left with half an account.
  runTask(() => response);
  return response;
};
export { handler as GET, handler as POST };
