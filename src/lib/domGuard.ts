// A page translator (Chrome's, Safari's) replaces text nodes with its own elements. React then removes or inserts
// before a node that is no longer where it left it, the DOM throws, and the whole page is replaced by the error
// screen. Here such a call is skipped instead: the translated text may stay stale, the page keeps working.
if (typeof Node === 'function' && Node.prototype) {
  const remove = Node.prototype.removeChild
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child
    return remove.call(this, child) as T
  }
  const insert = Node.prototype.insertBefore
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return insert.call(this, node, null) as T
    return insert.call(this, node, ref) as T
  }
}
