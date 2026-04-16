// UIをオブジェクトで表現する関数
function createElement(type, props, ...children){
	return{
		type,
		props: {
			...(props || {}),
			children: children.map(child =>
        typeof child === "object"
          ? child
          : createTextElement(child)
      )
		}
	}
}

// 文字を要素に変換する関数
function createTextElement(text) {
  return {
    type: "TEXT_ELEMENT",
    props: {
      nodeValue: text,
      children: [],
    },
  }
}

const React = {
	createElement,
}

// このコメントがあるとbabelがJSXをトランスパイルする際に、定義した関数が使用される
/** @jsx React.createElement */
const element = (
  <div id="foo">
    <a>bar</a>
    <b />
  </div>
)


const container = document.getElementById("root")
ReactDOM.render(element, container)