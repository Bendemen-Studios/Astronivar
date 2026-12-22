import {defineConfig} from 'vite';
// Vite does not discover tsconfig.client.json automatically. Explicitly use the
// automatic JSX runtime so TSX modules never depend on a global React variable.
export default defineConfig({esbuild:{jsx:'automatic'},build:{outDir:'dist/client'},server:{proxy:{'/api':'http://localhost:3000','/socket.io':{target:'http://localhost:3000',ws:true}}}});
