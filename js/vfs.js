/*
 * Sistema de archivos virtual (VFS)
 * ---------------------------------
 * Simula un árbol de directorios Linux en memoria, con dueños, permisos
 * (rwx para dueño y "otros") y los mismos mensajes de error que muestra
 * un Linux real configurado en español.
 *
 * Cada nodo es un objeto plano (se puede guardar con JSON):
 *   { type: 'dir',  mode, owner, mtime, children: { nombre: nodo } }
 *   { type: 'file', mode, owner, mtime, content, program?, binary?, device? }
 */
(function (ET) {
    'use strict';

    const MESSAGES = {
        ENOENT: 'No existe el archivo o el directorio',
        ENOTDIR: 'No es un directorio',
        EISDIR: 'Es un directorio',
        EEXIST: 'El archivo ya existe',
        EACCES: 'Permiso denegado',
        EPERM: 'Operación no permitida',
        ENOTEMPTY: 'El directorio no está vacío',
        EINVAL: 'Argumento inválido',
        EBUSY: 'Dispositivo o recurso ocupado'
    };

    class FsError extends Error {
        constructor(code, path) {
            super(MESSAGES[code] || code);
            this.code = code;
            this.path = path;
        }
    }

    // Fecha base para los archivos "de sistema" (hace unos días)
    const BASE_TIME = Date.now() - 3 * 24 * 3600 * 1000;

    function makeDir(opts = {}) {
        return {
            type: 'dir',
            mode: opts.mode !== undefined ? opts.mode : 0o755,
            owner: opts.owner || 'root',
            mtime: opts.mtime || BASE_TIME,
            children: {}
        };
    }

    function makeFile(content = '', opts = {}) {
        const node = {
            type: 'file',
            mode: opts.mode !== undefined ? opts.mode : 0o644,
            owner: opts.owner || 'root',
            mtime: opts.mtime || BASE_TIME,
            content: String(content)
        };
        if (opts.program) node.program = opts.program;
        if (opts.binary) node.binary = true;
        if (opts.device) node.device = opts.device;
        return node;
    }

    function clone(node) {
        return JSON.parse(JSON.stringify(node));
    }

    // Tamaño en bytes (UTF-8), como lo vería `ls -l` o `wc -c`
    function byteLength(text) {
        if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
        return unescape(encodeURIComponent(text)).length;
    }

    class VFS {
        constructor(root) {
            this.root = root || makeDir();
            // Callback opcional para registrar lecturas (lo usa el juego para los objetivos)
            this.onRead = null;
        }

        /* ---------- Rutas ---------- */

        static split(path) {
            return String(path).split('/').filter(Boolean);
        }

        static join(parts) {
            return '/' + parts.join('/');
        }

        /**
         * Convierte una ruta (absoluta, relativa, con ~ . ..) en un array absoluto.
         */
        static resolve(path, cwd = [], home = '/') {
            let p = String(path);
            if (p === '~' || p.startsWith('~/')) p = home + p.slice(1);
            const parts = p.startsWith('/') ? [] : [...cwd];
            for (const seg of VFS.split(p)) {
                if (seg === '.') continue;
                if (seg === '..') { parts.pop(); continue; }
                parts.push(seg);
            }
            return parts;
        }

        /* ---------- Permisos ---------- */

        static can(node, user, bit) {
            if (!node) return false;
            if (user === 'root') {
                // root puede leer y escribir todo; para ejecutar necesita algún bit x
                if (bit !== 1 || node.type === 'dir') return true;
                return (node.mode & 0o111) !== 0;
            }
            const shift = node.owner === user ? 6 : 0;
            return ((node.mode >> shift) & bit) !== 0;
        }

        canRead(node, user) { return VFS.can(node, user, 4); }
        canWrite(node, user) { return VFS.can(node, user, 2); }
        canExec(node, user) { return VFS.can(node, user, 1); }

        /* ---------- Acceso a nodos ---------- */

        /** Devuelve el nodo sin comprobar permisos (o null). */
        node(parts) {
            let cur = this.root;
            for (const seg of parts) {
                if (!cur || cur.type !== 'dir') return null;
                cur = cur.children[seg];
            }
            return cur || null;
        }

        /**
         * Devuelve el nodo comprobando que el usuario puede atravesar
         * cada directorio de la ruta (permiso x). Lanza FsError si no.
         */
        lookup(parts, user) {
            let cur = this.root;
            for (let i = 0; i < parts.length; i++) {
                if (cur.type !== 'dir') throw new FsError('ENOTDIR', parts.slice(0, i));
                if (!this.canExec(cur, user)) throw new FsError('EACCES', parts.slice(0, i));
                const next = cur.children[parts[i]];
                if (!next) throw new FsError('ENOENT', parts.slice(0, i + 1));
                cur = next;
            }
            return cur;
        }

        exists(parts) {
            return this.node(parts) !== null;
        }

        isDir(parts) {
            const n = this.node(parts);
            return !!n && n.type === 'dir';
        }

        isFile(parts) {
            const n = this.node(parts);
            return !!n && n.type === 'file';
        }

        /** Directorio padre con permiso de escritura (para crear/borrar dentro). */
        writableParent(parts, user) {
            if (parts.length === 0) throw new FsError('EBUSY', parts);
            const parent = this.lookup(parts.slice(0, -1), user);
            if (parent.type !== 'dir') throw new FsError('ENOTDIR', parts.slice(0, -1));
            if (!this.canWrite(parent, user) || !this.canExec(parent, user)) {
                throw new FsError('EACCES', parts);
            }
            return parent;
        }

        /* ---------- Lectura ---------- */

        list(parts, user) {
            const dir = this.lookup(parts, user);
            if (dir.type !== 'dir') throw new FsError('ENOTDIR', parts);
            if (!this.canRead(dir, user)) throw new FsError('EACCES', parts);
            return Object.keys(dir.children)
                .sort((a, b) => a.replace(/^\./, '').localeCompare(b.replace(/^\./, ''), 'es'))
                .map(name => [name, dir.children[name]]);
        }

        readFile(parts, user) {
            const node = this.lookup(parts, user);
            if (node.type === 'dir') throw new FsError('EISDIR', parts);
            if (!this.canRead(node, user)) throw new FsError('EACCES', parts);
            if (node.device === 'null') return '';
            if (this.onRead) this.onRead(VFS.join(parts), node);
            return node.content;
        }

        /* ---------- Escritura ---------- */

        writeFile(parts, content, user, { append = false, mode, owner } = {}) {
            const existing = this.node(parts);
            if (existing) {
                // Comprobar que se puede llegar hasta él
                this.lookup(parts, user);
                if (existing.type === 'dir') throw new FsError('EISDIR', parts);
                if (existing.device === 'null') return existing;
                if (!this.canWrite(existing, user)) throw new FsError('EACCES', parts);
                existing.content = append ? existing.content + content : String(content);
                existing.mtime = Date.now();
                return existing;
            }
            const parent = this.writableParent(parts, user);
            const file = makeFile(content, {
                mode: mode !== undefined ? mode : 0o644,
                owner: owner || user,
                mtime: Date.now()
            });
            parent.children[parts[parts.length - 1]] = file;
            parent.mtime = Date.now();
            return file;
        }

        touch(parts, user) {
            const existing = this.node(parts);
            if (existing) {
                this.lookup(parts, user);
                if (user !== 'root' && existing.owner !== user && !this.canWrite(existing, user)) {
                    throw new FsError('EACCES', parts);
                }
                existing.mtime = Date.now();
                return existing;
            }
            return this.writeFile(parts, '', user);
        }

        mkdir(parts, user, { parents = false } = {}) {
            if (parts.length === 0) throw new FsError('EEXIST', parts);
            if (parents) {
                for (let i = 1; i <= parts.length; i++) {
                    const sub = parts.slice(0, i);
                    const n = this.node(sub);
                    if (n) {
                        if (n.type !== 'dir') throw new FsError('ENOTDIR', sub);
                        continue;
                    }
                    this.mkdir(sub, user);
                }
                return this.node(parts);
            }
            if (this.node(parts)) throw new FsError('EEXIST', parts);
            const parent = this.writableParent(parts, user);
            const dir = makeDir({ owner: user, mtime: Date.now() });
            parent.children[parts[parts.length - 1]] = dir;
            parent.mtime = Date.now();
            return dir;
        }

        rmdir(parts, user) {
            const node = this.lookup(parts, user);
            if (node.type !== 'dir') throw new FsError('ENOTDIR', parts);
            if (Object.keys(node.children).length > 0) throw new FsError('ENOTEMPTY', parts);
            const parent = this.writableParent(parts, user);
            delete parent.children[parts[parts.length - 1]];
        }

        /** Borra un archivo (o un directorio si recursive=true). */
        remove(parts, user, { recursive = false } = {}) {
            const node = this.lookup(parts, user);
            if (node.type === 'dir' && !recursive) throw new FsError('EISDIR', parts);
            const parent = this.writableParent(parts, user);
            if (node.type === 'dir') {
                // Para borrar el contenido hay que poder escribir en cada subdirectorio
                this._checkTreeWritable(node, parts, user);
            }
            delete parent.children[parts[parts.length - 1]];
            parent.mtime = Date.now();
        }

        _checkTreeWritable(dir, parts, user) {
            if (Object.keys(dir.children).length === 0) return;
            if (!this.canWrite(dir, user) || !this.canExec(dir, user) || !this.canRead(dir, user)) {
                throw new FsError('EACCES', parts);
            }
            for (const [name, child] of Object.entries(dir.children)) {
                if (child.type === 'dir') this._checkTreeWritable(child, [...parts, name], user);
            }
        }

        copy(src, dst, user, { recursive = false } = {}) {
            const node = this.lookup(src, user);
            if (node.type === 'dir' && !recursive) throw new FsError('EISDIR', src);
            if (node.type === 'dir') {
                // No se puede copiar un directorio dentro de sí mismo
                if (dst.length > src.length && src.every((s, i) => dst[i] === s)) {
                    throw new FsError('EINVAL', dst);
                }
                this._checkTreeReadable(node, src, user);
            } else if (!this.canRead(node, user)) {
                throw new FsError('EACCES', src);
            }
            const existing = this.node(dst);
            if (existing && existing.type === 'dir' && node.type !== 'dir') throw new FsError('EISDIR', dst);
            if (existing && existing.type !== 'dir' && node.type === 'dir') throw new FsError('ENOTDIR', dst);
            if (node.type === 'file') {
                if (this.onRead) this.onRead(VFS.join(src), node);
                const file = this.writeFile(dst, node.content, user, { mode: node.mode });
                if (node.program) file.program = node.program;
                if (node.binary) file.binary = true;
                return file;
            }
            const parent = this.writableParent(dst, user);
            const copy = clone(node);
            this._chownTree(copy, user);
            if (existing) {
                Object.assign(existing.children, copy.children);
            } else {
                parent.children[dst[dst.length - 1]] = copy;
            }
            return copy;
        }

        _checkTreeReadable(dir, parts, user) {
            if (!this.canRead(dir, user) || !this.canExec(dir, user)) throw new FsError('EACCES', parts);
            for (const [name, child] of Object.entries(dir.children)) {
                if (child.type === 'dir') this._checkTreeReadable(child, [...parts, name], user);
                else if (!this.canRead(child, user)) throw new FsError('EACCES', [...parts, name]);
            }
        }

        _chownTree(node, user) {
            node.owner = user;
            node.mtime = Date.now();
            if (node.type === 'dir') Object.values(node.children).forEach(c => this._chownTree(c, user));
        }

        move(src, dst, user) {
            if (src.length === 0) throw new FsError('EBUSY', src);
            const node = this.lookup(src, user);
            if (node.type === 'dir' && dst.length > src.length && src.every((s, i) => dst[i] === s)) {
                throw new FsError('EINVAL', dst);
            }
            const srcParent = this.writableParent(src, user);
            const existing = this.node(dst);
            if (existing && existing === node) return node;
            if (existing && existing.type === 'dir') {
                if (node.type !== 'dir') throw new FsError('EISDIR', dst);
                if (Object.keys(existing.children).length > 0) throw new FsError('ENOTEMPTY', dst);
            }
            if (existing && existing.type !== 'dir' && node.type === 'dir') throw new FsError('ENOTDIR', dst);
            const dstParent = this.writableParent(dst, user);
            delete srcParent.children[src[src.length - 1]];
            dstParent.children[dst[dst.length - 1]] = node;
            srcParent.mtime = dstParent.mtime = Date.now();
            return node;
        }

        chmod(parts, mode, user) {
            const node = this.lookup(parts, user);
            if (user !== 'root' && node.owner !== user) throw new FsError('EPERM', parts);
            node.mode = mode & 0o7777;
            return node;
        }

        chown(parts, owner, user) {
            const node = this.lookup(parts, user);
            if (user !== 'root') throw new FsError('EPERM', parts);
            node.owner = owner;
            return node;
        }

        /* ---------- Utilidades ---------- */

        /** Recorre el árbol (para find, tree, autocompletado...). */
        walk(parts, fn, depth = 0) {
            const node = this.node(parts);
            if (!node) return;
            fn(parts, node, depth);
            if (node.type === 'dir') {
                for (const name of Object.keys(node.children).sort()) {
                    this.walk([...parts, name], fn, depth + 1);
                }
            }
        }

        toJSON() {
            return clone(this.root);
        }

        static fromJSON(data) {
            return new VFS(clone(data));
        }
    }

    // Formatea los permisos como los muestra `ls -l`: drwxr-xr-x
    VFS.modeString = function (node) {
        const type = node.type === 'dir' ? 'd' : (node.device ? 'c' : '-');
        let s = type;
        for (const shift of [6, 3, 0]) {
            const bits = (node.mode >> shift) & 7;
            s += (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (bits & 1 ? 'x' : '-');
        }
        if (node.mode & 0o1000) s = s.slice(0, 9) + (s[9] === 'x' ? 't' : 'T');
        return s;
    };

    VFS.size = function (node) {
        if (node.type === 'dir') return 4096;
        if (node.device) return 0;
        return byteLength(node.content);
    };

    VFS.makeDir = makeDir;
    VFS.makeFile = makeFile;
    VFS.FsError = FsError;
    VFS.MESSAGES = MESSAGES;
    VFS.BASE_TIME = BASE_TIME;
    VFS.byteLength = byteLength;

    ET.VFS = VFS;
})(globalThis.ET = globalThis.ET || {});
