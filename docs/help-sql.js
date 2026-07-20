(function () {
  'use strict';

  var keywords = new Set(('ADD ALTER AND AS ASC BEGIN BETWEEN BY CASE CATCH CHECK COLUMN COMMIT CONSTRAINT CREATE CROSS DATABASE DECLARE DEFAULT DELETE DESC DISTINCT DROP ELSE END EXEC EXISTS FOREIGN FROM FULL GROUP HAVING IF IN INDEX INNER INSERT INTO IS JOIN KEY LEFT LIKE NOT NULL ON OR ORDER OUTER PRIMARY PROCEDURE REFERENCES RETURN RIGHT ROLLBACK SELECT SET TABLE THEN TOP TRANSACTION TRIGGER UNION UNIQUE UPDATE USE VALUES VIEW WHEN WHERE WHILE WITH').split(' '));
  var functions = new Set(('AVG CAST COALESCE CONVERT COUNT DATEADD DATEDIFF GETDATE ISNULL MAX MIN NULLIF ROUND SUM').split(' '));

  function escapeHtml(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function token(type, value) {
    return '<span class="sql-' + type + '">' + escapeHtml(value) + '</span>';
  }

  function highlight(sql) {
    var output = '';
    var index = 0;
    while (index < sql.length) {
      var rest = sql.slice(index);
      var match;
      if ((match = rest.match(/^--[^\n]*/))) {
        output += token('comment', match[0]); index += match[0].length;
      } else if ((match = rest.match(/^\/\*[\s\S]*?\*\//))) {
        output += token('comment', match[0]); index += match[0].length;
      } else if ((match = rest.match(/^(?:N)?'(?:''|[^'])*'/i))) {
        output += token('string', match[0]); index += match[0].length;
      } else if ((match = rest.match(/^@[A-Za-z_][A-Za-z0-9_]*/))) {
        output += token('variable', match[0]); index += match[0].length;
      } else if ((match = rest.match(/^\b\d+(?:\.\d+)?\b/))) {
        output += token('number', match[0]); index += match[0].length;
      } else if ((match = rest.match(/^\b[A-Za-z_][A-Za-z0-9_]*\b/))) {
        var upper = match[0].toUpperCase();
        output += keywords.has(upper) ? token('keyword', match[0]) : functions.has(upper) ? token('function', match[0]) : escapeHtml(match[0]);
        index += match[0].length;
      } else {
        output += escapeHtml(sql[index]); index += 1;
      }
    }
    return output;
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var copied = document.execCommand('copy');
    area.remove();
    return copied;
  }

  async function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return fallbackCopy(text);
  }

  function enhance(pre) {
    var sql = pre.textContent.replace(/^\n+|\s+$/g, '');
    var shell = document.createElement('div');
    shell.className = 'sql-shell';
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-sql';
    button.textContent = '⧉ Копировать';
    button.setAttribute('aria-label', 'Копировать SQL-запрос');
    pre.parentNode.insertBefore(shell, pre);
    shell.appendChild(button);
    shell.appendChild(pre);
    pre.innerHTML = '<code class="sql-code">' + highlight(sql).split('\n').map(function (line) { return '<span class="sql-line">' + (line || ' ') + '</span>'; }).join('') + '</code>';

    button.addEventListener('click', async function () {
      button.classList.remove('copied', 'failed');
      try {
        if (!(await copy(sql))) throw new Error('Copy failed');
        button.classList.add('copied');
        button.textContent = '✓ Скопировано';
      } catch (_error) {
        button.classList.add('failed');
        button.textContent = 'Не скопировано';
      }
      window.setTimeout(function () {
        button.classList.remove('copied', 'failed');
        button.textContent = '⧉ Копировать';
      }, 1800);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('pre').forEach(enhance);
  });
}());
