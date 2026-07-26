// createElement：JSXから仮想DOMを作成する
function createElement(type, props, ...children) {
  return {
    type,
    props: {
      ...(props || {}),
      children: children
        .flat(Infinity)
        .filter(
          child =>
            child !== null &&
            child !== undefined &&
            child !== false &&
            child !== true
        )
        .map(child =>
          typeof child === "object"
            ? child
            : createTextElement(child)
        ),
    },
  };
}

function createTextElement(text) {
  return {
    type: "TEXT_ELEMENT",
    props: {
      nodeValue: String(text),
      children: [],
    },
  };
}

const isEvent = key => key.startsWith("on");
const isProperty = key => key !== "children" && !isEvent(key);
const isNew = (prev, next) => key => prev[key] !== next[key];
const isGone = (prev, next) => key => !(key in next);

function createDom(fiber) {
  const dom =
    fiber.type === "TEXT_ELEMENT"
      ? document.createTextNode("")
      : document.createElement(fiber.type);

  updateDom(dom, {}, fiber.props);
  return dom;
}

function updateDom(dom, prevProps, nextProps) {
  Object.keys(prevProps)
    .filter(isEvent)
    .filter(
      key =>
        !(key in nextProps) ||
        isNew(prevProps, nextProps)(key)
    )
    .forEach(name => {
      const eventType = name.slice(2).toLowerCase();
      dom.removeEventListener(eventType, prevProps[name]);
    });

  Object.keys(prevProps)
    .filter(isProperty)
    .filter(isGone(prevProps, nextProps))
    .forEach(name => {
      if (name === "style") {
        dom.removeAttribute("style");
      } else if (name in dom) {
        dom[name] = "";
      } else {
        dom.removeAttribute(name);
      }
    });

  Object.keys(nextProps)
    .filter(isProperty)
    .filter(isNew(prevProps, nextProps))
    .forEach(name => {
      if (
        name === "style" &&
        typeof nextProps[name] === "object"
      ) {
        Object.assign(dom.style, nextProps[name]);
      } else if (name in dom) {
        dom[name] = nextProps[name];
      } else {
        dom.setAttribute(name, nextProps[name]);
      }
    });

  Object.keys(nextProps)
    .filter(isEvent)
    .filter(isNew(prevProps, nextProps))
    .forEach(name => {
      const eventType = name.slice(2).toLowerCase();
      dom.addEventListener(eventType, nextProps[name]);
    });
}

let nextUnitOfWork = null;
let workInProgressRoot = null;
let currentRoot = null;
let deletions = [];
let workInProgressFiber = null;
let hookIndex = 0;

// render：仮想DOMから実際のDOMを生成する
function render(element, container) {
  workInProgressRoot = {
    dom: container,
    props: {
      children: [element],
    },
    alternate: currentRoot,
  };

  deletions = [];
  nextUnitOfWork = workInProgressRoot;
}

// Fiber：処理を分割し、中断・再開できる
function performUnitOfWork(fiber) {
  const isFunctionComponent =
    typeof fiber.type === "function";

  if (isFunctionComponent) {
    updateFunctionComponent(fiber);
  } else {
    updateHostComponent(fiber);
  }

  if (fiber.child) {
    return fiber.child;
  }

  let nextFiber = fiber;

  while (nextFiber) {
    if (nextFiber.sibling) {
      return nextFiber.sibling;
    }

    nextFiber = nextFiber.parent;
  }

  return null;
}

function updateFunctionComponent(fiber) {
  workInProgressFiber = fiber;
  hookIndex = 0;
  workInProgressFiber.hooks = [];

  const result = fiber.type(fiber.props);
  const children = Array.isArray(result) ? result : [result];

  reconcileChildren(fiber, children);
}

function updateHostComponent(fiber) {
  if (!fiber.dom) {
    fiber.dom = createDom(fiber);
  }

  reconcileChildren(
    fiber,
    fiber.props.children || []
  );
}

// diff：変更された部分だけを更新する
function reconcileChildren(parentFiber, elements) {
  let index = 0;
  let oldFiber =
    parentFiber.alternate &&
    parentFiber.alternate.child;
  let previousSibling = null;

  while (index < elements.length || oldFiber) {
    const element = elements[index];
    let newFiber = null;

    const sameType =
      oldFiber &&
      element &&
      element.type === oldFiber.type;

    if (sameType) {
      newFiber = {
        type: oldFiber.type,
        props: element.props,
        dom: oldFiber.dom,
        parent: parentFiber,
        alternate: oldFiber,
        effectTag: "UPDATE",
      };
    }

    if (element && !sameType) {
      newFiber = {
        type: element.type,
        props: element.props,
        dom: null,
        parent: parentFiber,
        alternate: null,
        effectTag: "PLACEMENT",
      };
    }

    if (oldFiber && !sameType) {
      oldFiber.effectTag = "DELETION";
      deletions.push(oldFiber);
    }

    if (oldFiber) {
      oldFiber = oldFiber.sibling;
    }

    if (newFiber) {
      if (index === 0) {
        parentFiber.child = newFiber;
      } else if (previousSibling) {
        previousSibling.sibling = newFiber;
      }

      previousSibling = newFiber;
    }

    index++;
  }
}

function commitRoot() {
  deletions.forEach(fiber => {
    const domParent = findDomParent(fiber);
    commitDeletion(fiber, domParent);
  });

  commitWork(workInProgressRoot.child);

  currentRoot = workInProgressRoot;
  workInProgressRoot = null;

  runEffects(currentRoot.child);
}

function findDomParent(fiber) {
  let parentFiber = fiber.parent;

  while (parentFiber && !parentFiber.dom) {
    parentFiber = parentFiber.parent;
  }

  return parentFiber.dom;
}

function commitWork(fiber) {
  if (!fiber) {
    return;
  }

  const domParent = findDomParent(fiber);

  if (
    fiber.effectTag === "PLACEMENT" &&
    fiber.dom
  ) {
    domParent.appendChild(fiber.dom);
  } else if (
    fiber.effectTag === "UPDATE" &&
    fiber.dom
  ) {
    updateDom(
      fiber.dom,
      fiber.alternate.props,
      fiber.props
    );
  }

  commitWork(fiber.child);
  commitWork(fiber.sibling);
}

function commitDeletion(fiber, domParent) {
  if (fiber.dom) {
    domParent.removeChild(fiber.dom);
    return;
  }

  if (fiber.child) {
    commitDeletion(fiber.child, domParent);
  }
}

// useState・useEffectはFiberを利用して動作する
function useState(initialState) {
  const oldHook =
    workInProgressFiber.alternate &&
    workInProgressFiber.alternate.hooks &&
    workInProgressFiber.alternate.hooks[hookIndex];

  const hook = {
    type: "state",
    state:
      oldHook && oldHook.type === "state"
        ? oldHook.state
        : typeof initialState === "function"
          ? initialState()
          : initialState,
    queue: [],
  };

  const actions =
    oldHook && oldHook.type === "state"
      ? oldHook.queue
      : [];

  actions.forEach(action => {
    hook.state =
      typeof action === "function"
        ? action(hook.state)
        : action;
  });

  const setState = action => {
    hook.queue.push(action);

    workInProgressRoot = {
      dom: currentRoot.dom,
      props: currentRoot.props,
      alternate: currentRoot,
    };

    deletions = [];
    nextUnitOfWork = workInProgressRoot;
  };

  workInProgressFiber.hooks.push(hook);
  hookIndex++;

  return [hook.state, setState];
}

function useEffect(effect, deps) {
  const oldHook =
    workInProgressFiber.alternate &&
    workInProgressFiber.alternate.hooks &&
    workInProgressFiber.alternate.hooks[hookIndex];

  const oldDeps =
    oldHook && oldHook.type === "effect"
      ? oldHook.deps
      : undefined;

  const hasChanged =
    deps === undefined ||
    oldDeps === undefined ||
    deps.length !== oldDeps.length ||
    deps.some((dep, index) => !Object.is(dep, oldDeps[index]));

  const hook = {
    type: "effect",
    effect,
    deps,
    hasChanged,
    cleanup:
      oldHook && oldHook.type === "effect"
        ? oldHook.cleanup
        : undefined,
  };

  workInProgressFiber.hooks.push(hook);
  hookIndex++;
}

function runEffects(fiber) {
  if (!fiber) {
    return;
  }

  if (fiber.hooks) {
    fiber.hooks.forEach(hook => {
      if (
        hook.type === "effect" &&
        hook.hasChanged
      ) {
        if (typeof hook.cleanup === "function") {
          hook.cleanup();
        }

        const cleanup = hook.effect();
        hook.cleanup =
          typeof cleanup === "function"
            ? cleanup
            : undefined;
      }
    });
  }

  runEffects(fiber.child);
  runEffects(fiber.sibling);
}

function workLoop(deadline) {
  let shouldYield = false;

  while (nextUnitOfWork && !shouldYield) {
    nextUnitOfWork =
      performUnitOfWork(nextUnitOfWork);

    shouldYield =
      deadline.timeRemaining() < 1;
  }

  if (!nextUnitOfWork && workInProgressRoot) {
    commitRoot();
  }

  scheduleWorkLoop();
}

function scheduleWorkLoop() {
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(workLoop);
    return;
  }

  setTimeout(
    () =>
      workLoop({
        timeRemaining: () => 5,
      }),
    1
  );
}

// ここから各関数呼び出す
const React = {
  createElement,
  useState,
  useEffect,
};

const ReactDOM = {
  render,
};

function App() {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    console.log(`count: ${count}`);

    return () => {
      console.log(`cleanup: ${count}`);
    };
  }, [count]);

  return React.createElement(
    "div",
    { id: "foo" },
    React.createElement("h1", null, "React"),
    React.createElement("p", null, "Count: ", count),
    React.createElement(
      "button",
      {
        onClick: () =>
          setCount(previousCount => previousCount + 1),
      },
      "カウントアップ"
    ),
    React.createElement("a", null),
    React.createElement("b", null)
  );
}

const container = document.getElementById("root");

ReactDOM.render(React.createElement(App, null), container);
scheduleWorkLoop();
