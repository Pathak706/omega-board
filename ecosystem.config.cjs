module.exports = {
  apps: [
    {
      name: 'omega-backend',
      script: 'npx',
      args: 'tsx src/index.ts',
      cwd: './backend',
      watch: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
      env: {
        NODE_ENV: 'development',
      },
    },
  ],
};
