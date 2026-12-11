const special_operators = ["|>", "??"],
  multiplicative_operators = ["*", "/", "%", "<<", ">>", ">>>", "&", "^"],
  additive_operators = ["+", "-", "|"],
  comparison_operators = [">", "<", "<=", ">=", "==", "!="],
  assignment_operators = multiplicative_operators
    .concat(additive_operators)
    .map((operator) => operator + "=")
    .concat("="),
  builtin_types = [
    "type_expr",
    "rawptr",
    "i8",
    "i16",
    "i32",
    "i64",
    "u8",
    "u16",
    "u32",
    "u64",
    "f32",
    "f64",
    "bool",
    "void",
    "any",
    "package_id",
    "str",
    "cstr",
    "dyn_str",
  ],
  op_prec = {
    control_flow: 11,
    r_unary: 10,
    l_unary: 9,
    multiplicative: 8,
    membership: 7,
    additive: 6,
    comparison: 5,
    range: 4,
    and: 3,
    or: 2,
    ternary: 1,
  },
  letter = /[A-Za-z_]/,
  unicodeDigit = /[0-9]/,
  hexDigit = /[0-9a-fA-F]/,
  octalDigit = /[0-7]/,
  decimalDigit = /[0-9]/,
  binaryDigit = /[01]/,
  hexDigits = seq(hexDigit, repeat(seq(optional("_"), hexDigit))),
  octalDigits = seq(octalDigit, repeat(seq(optional("_"), octalDigit))),
  decimalDigits = seq(decimalDigit, repeat(seq(optional("_"), decimalDigit))),
  binaryDigits = seq(binaryDigit, repeat(seq(optional("_"), binaryDigit))),
  hexLiteral = seq("0", choice("x", "X"), optional("_"), hexDigits),
  octalLiteral = seq("0", choice("o", "O"), optional("_"), octalDigits),
  decimalLiteral = choice(
    "0",
    seq(/[1-9]/, optional(seq(optional("_"), decimalDigits))),
  ),
  binaryLiteral = seq("0", choice("b", "B"), optional("_"), binaryDigits),
  intLiteral = choice(binaryLiteral, decimalLiteral, octalLiteral, hexLiteral),
  decimalExponent = seq(
    choice("e", "E"),
    optional(choice("+", "-")),
    decimalDigits,
  ),
  decimalFloatLiteral = seq(
    choice(
      seq(
        decimalDigits,
        ".",
        optional(decimalDigits),
        optional(decimalExponent),
      ),
      seq(decimalDigits, decimalExponent),
      seq(".", decimalDigits, optional(decimalExponent)),
    ),
    optional("f"),
  ),
  // hexExponent = seq(
  //   choice("p", "P"),
  //   optional(choice("+", "-")),
  //   decimalDigits,
  // ),
  // hexMantissa = choice(
  //   seq(optional("_"), hexDigits, ".", optional(hexDigits)),
  //   seq(optional("_"), hexDigits),
  //   seq(".", hexDigits),
  // ),
  // hexFloatLiteral = seq("0", choice("x", "X"), hexMantissa, hexExponent),
  floatLiteral = decimalFloatLiteral; // choice(decimalFloatLiteral, hexFloatLiteral),

const list = (sep, rule) => optional(seq(rule, repeat(seq(sep, rule))));
const list1 = (sep, rule) => seq(rule, repeat(seq(sep, rule)));
const body = ($, rule) => repeat(choice(seq(rule, $._semi), ";"));
const commas = ($, rule) =>
  optional(seq(rule, repeat(seq($._comma, rule)), optional($._comma)));

module.exports = grammar({
  name: "onyx",
  extras: ($) => [$.comment, /[ \t\r\n]/],
  inline: ($) => [],
  word: ($) => $.identifier,
  conflicts: ($) => [[$.parameter_list, $._quick_params]],
  externals: ($) => [$.automatic_semicolon, $.multi_line_string],

  rules: {
    source_file: ($) =>
      seq(
        optional($.package_clause),
        repeat(choice(seq($._top, $._semi), ";")),
      ),

    _semi: ($) => choice(";", $.automatic_semicolon),
    _comma: ($) => choice(",", $.automatic_semicolon),

    package_clause: ($) =>
      seq(
        optional(field("docs", $.doc_comment)),
        alias("package", $.keyword),
        field("name", $.identifier_list),
      ),

    _top: ($) =>
      choice($.use_statement, $._top_level_statement, $._top_level_declaration),

    // Top-level statements
    use_statement: ($) =>
      prec.right(
        seq(
          alias("use", $.keyword),
          field("package_name", $.identifier_list),
          optional($._use_stmt_body),
        ),
      ),

    identifier_list: ($) => $._identifier_list,

    _use_stmt_body: ($) =>
      seq(
        "{",
        commas(
          $,
          seq(
            $._use_stmt_body_term,
            optional(seq(alias("::", $.operator), $._use_stmt_body_term)),
          ),
        ),
        "}",
      ),

    _use_stmt_body_term: ($) =>
      choice($.identifier, alias("package", $.keyword), alias("*", $.wildcard)),

    _top_level_statement: ($) =>
      choice(
        $.load_directive,
        $.error_directive,
        $.export_directive,
        $.js_directive,
        $.overload_directive,
        $.match_directive,
        $.operator_directive,
        $.if_directive,
        $.scope_directive,
        $.init_declaration,
        $.foreign_block_declaration,
        $.object_block_declaration,
        $.package_parameters_directive,
      ),

    load_directive: ($) =>
      seq(
        "#",
        choice(
          "load",
          "load_recursive",
          "load_all",
          "load_all_recursive",
          "load_path",
          "library_path",
          "library",
        ),
        $._expression,
      ),

    error_directive: ($) =>
      seq(alias("#error", $.compiler_directive), $._expression),
    export_directive: ($) =>
      seq(
        alias("#export", $.compiler_directive),
        field("name", $._factor_no_call),
        field("value", $._expression),
      ),
    js_directive: ($) =>
      seq(
        alias("#js", $.compiler_directive),
        optional(seq(alias("#order", $.compiler_directive), $._expression)),
        choice(
          optional(
            seq(
              alias("#file", $.compiler_directive),
              field("file", $._expression),
            ),
          ),
          field("code", $._expression),
        ),
      ),
    overload_directive: ($) =>
      seq(
        alias("#overload", $.compiler_directive),
        optional(
          seq(alias("#order", $.compiler_directive), field("order", $.int_literal)),
        ),
        field("overloaded_func", $.identifier_list),
        optional(alias("::", $.punctuation)),
        field("overload", $._proc_option),
      ),
    match_directive: ($) =>
      seq(
        alias("#match", $.compiler_directive),
        optional(
          seq(alias("#order", $.compiler_directive), field("order", $.int_literal)),
        ),
        field("overloaded_func", $.identifier_list),
        optional(alias("::", $.punctuation)),
        field("overload", $._proc_option),
      ),
    operator_directive: ($) =>
      seq(
        alias("#operator", $.compiler_directive),
        field(
          "operator",
          choice(
            ...[
              ...multiplicative_operators,
              ...additive_operators,
              ...comparison_operators,
              "[]",
              "[]=",
              "&[]",
            ].map((x) => alias(x, $.operator)),
          ),
        ),
        optional(
          seq(
            alias("#order", $.compiler_directive),
            field("order", $.int_literal),
          ),
        ),
        optional(alias("::", $.punctuation)),
        field("overload", $._expression),
      ),

    if_directive: ($) =>
      prec.left(
        4,
        seq(
          alias("#if", $.compiler_directive),
          field("condition", $._expression),
          "{",
          body($, $._top),
          "}",
          optional(
            seq(
              alias("else", $.keyword),
              "{",
              body($, $._top),
              "}",
            ),
          ),
        ),
      ),

    procedural_if_directive: ($) =>
      prec.left(
        4,
        seq(
          alias("#if", $.compiler_directive),
          field("condition", $._expression),
          "{",
          body($, $._statement),
          "}",
          optional(
            seq(
              alias("else", $.keyword),
              "{",
              body($, $._statement),
              "}",
            ),
          ),
        ),
      ),

    scope_directive: ($) =>
      seq(
        choice(
          alias("#local", $.compiler_directive),
          alias("#package", $.compiler_directive),
        ),
        optional(seq("{", body($, $._top), "}")),
      ),

    _top_level_declaration: ($) =>
      choice(
        $.global_declaration,
        alias($._top_level_binding_declaration, $.binding_declaration),
      ),

    global_declaration: ($) =>
      seq(
        repeat($.tag),
        optional(seq(alias("#thread_local", $.compiler_directive))),
        prec.right(
          1,
          seq(
            field("name", alias($.identifier, $.const_identifier)),
            alias(":", $.operator),
            choice(
              field("type", $._type),
              seq(
                optional(field("type", $._type)),
                alias("=", $.operator),
            field("value", choice(
              $._expression,
              $.function_definition,
              $.macro_definition,
              $.struct_type,
              $.union_type,
              $.enum_type,
            )),
              ),
            ),
          ),
        ),
      ),

    _top_level_binding_declaration: ($) =>
      seq(
        repeat($.doc_comment),
        repeat($.tag),
        prec.right(
          3,
          seq(
            field("name", alias($._non_proc_type, $.const_identifier)),
            alias("::", $.operator),
            field("value", choice(
              $._top_level_expression,
              $.function_definition,
              $.macro_definition,
            )),
          ),
        ),
      ),

    _top_level_expression: ($) =>
      choice(
        $.global_declaration,
        $._type_in_expression,
        $.struct_type,
        $.union_type,
        $.enum_type,
        $.interface_declaration,
        $.macro_definition,
        $.match_declaration,
        $.init_declaration,
        $.foreign_block_declaration,
        $.object_block_declaration,
        $.compiler_extension_declaration,
        $._expression,
      ),

    binding_declaration: ($) =>
      seq(
        prec.right(
          1,
          seq(
            field("name", alias($.identifier, $.const_identifier)),
            alias("::", $.operator),
            field("value", choice(
              $._expression,
              $.function_definition,
              $.macro_definition,
              $.struct_type,
              $.union_type,
              $.enum_type,
            )),
          ),
        ),
      ),

    interface_declaration: ($) =>
      seq(
        alias("interface", $.keyword),
        field("parameters", $.parameter_list),
        "{",
        body($, choice($.interface_sentinel, $.interface_expression)),
        "}",
      ),

    interface_sentinel: ($) =>
      seq(
        field("name", $.identifier),
        alias("as", $.keyword),
        field("type", $._type),
      ),

    interface_expression: ($) =>
      choice(
        field("expression", $._expression),
        seq(
          "{",
          field("expression", $._expression),
          "}",
          "->",
          field("type", $._type),
        ),
      ),

    match_declaration: ($) =>
      seq(
        alias("#match", $.compiler_directive),
        repeat(
          choice(
            alias("#locked", $.compiler_directive),
            alias("#local", $.compiler_directive),
          ),
        ),
        optional(seq("->", field("expected_type", $._type))),
        "{",
        commas($, $._overload_option),
        "}",
      ),

    _overload_option: ($) =>
      seq(
        optional(
          seq(alias("#order", $.compiler_directive), field("order", $.int_literal)),
        ),
        $._proc_option,
      ),

    _proc_option: ($) =>
      choice(
        $.macro_definition,
        $.function_definition,
        seq($.parameter_list, "=>", field("body", $._expression)),
        $._expression,
      ),

    init_declaration: ($) =>
      seq(
        alias("#init", $.compiler_directive),
        repeat(seq(alias("#after", $.compiler_directive), $._factor_no_call)),
        choice($.function_definition, $.quick_function_expression),
      ),

    foreign_block_declaration: ($) =>
      seq(
        alias("#foreign", $.compiler_directive),
        optional(alias("#dyncall", $.compiler_directive)),
        field("module_name", $._expression),
        "{",
        body($, $._top),
        "}",
      ),

    object_block_declaration: ($) =>
      seq(
        alias("#object", $.compiler_directive),
        field("filename", $._expression),
        "{",
        body($, choice($._top, $.provide_directive)),
        "}",
      ),

    // Definition: #package_parameters(name: Type = value) { immediate }
    // Provider:   #package_parameters package.name(name = value)
    package_parameters_directive: ($) =>
      seq(
        alias("#package_parameters", $.compiler_directive),
        choice(
          seq(
            field("parameters", $.package_parameter_list),
            optional(seq("{", body($, $._top), "}")),
          ),
          seq(
            field("package_name", $.identifier_list),
            field("arguments", $.package_parameter_arguments),
          ),
        ),
      ),

    package_parameter_list: ($) =>
      seq("(", commas($, $.package_parameter), ")"),

    package_parameter: ($) =>
      seq(
        field("name", $.identifier),
        ":",
        field("type", $._type),
        optional(
          seq(
            alias("=", $.operator),
            field("value", $._package_parameter_value),
          ),
        ),
      ),

    package_parameter_arguments: ($) =>
      seq("(", commas($, $.package_parameter_argument), ")"),

    package_parameter_argument: ($) =>
      seq(
        field("name", $.identifier),
        alias("=", $.operator),
        field("value", $._package_parameter_value),
      ),

    _package_parameter_value: ($) =>
      choice(
        $._expression,
        $.function_definition,
      ),

    provide_directive: ($) =>
      seq(
        alias("#provide", $.compiler_directive),
        "{",
        body(
          $,
          choice(
            $.namespace_directive,
            alias($._top_level_binding_declaration, $.binding_declaration),
          ),
        ),
        "}",
      ),

    namespace_directive: ($) =>
      seq(
        alias("#namespace", $.compiler_directive),
        field("name", alias($._expression, $.expression)),
      ),

    compiler_extension_declaration: ($) =>
      seq(
        alias("#compiler_extension", $.compiler_directive),
        field("name", $.string_literal),
        "{",
        commas($, $.identifier),
        "}",
      ),

    _type: ($) => choice(alias($._proc_type, $.proc_type), $._non_proc_type),

    _proc_type: ($) =>
      seq(
        "(",
        commas(
          $,
          seq(
            optional(seq(field("parameter_name", $.identifier), ":")),
            field("parameter_type", $._type),
          ),
        ),
        ")",
        "->",
        field("return_type", $._type),
      ),

    _type_in_expression: ($) =>
      prec.right(1, choice(
          seq(alias("#type", $.compiler_directive), $._simple_type),
          alias(
            seq(alias("#distinct", $.compiler_directive), $._type),
            $.distinct_type,
          ),
          alias(choice(...builtin_types), $.type_identifier),
          alias(seq("[]", $._type), $.slice_type),
          alias(seq("[&]", $._type), $.multi_pointer_type),
          alias(seq("[..]", $._type), $.dynamic_array_type),
          alias(seq("?", $._type), $.optional_type),
          alias(
            seq("[", field("count", $._expression), "]", $._type),
            $.array_type,
          ),
          seq(
            "$",
            alias($.identifier, $.polymorphic_variable),
            optional(
              seq(
                "/",
                choice(
                  $._factor,
                  seq("{", commas($, $._factor), "}"),
                ),
              ),
            ),
          ),
          alias(seq("typeof", field("expr", $._expression)), $.typeof_type),
          alias("#Self", $.compiler_directive),
        )),

    _simple_type: ($) => $._type_in_expression,

    _non_proc_type: ($) =>
      prec.right(
        1,
        choice(
          seq(
            $.identifier,
            prec.right(
              12,
              repeat(
                choice(
                  alias($.argument_list, $.poly_call_type),
                  alias(seq(".", $.identifier), $.selector),
                ),
              ),
            ),
          ),
          $._type_in_expression,
          $.struct_type,
          $.union_type,
          $.enum_type,
          alias(seq("&", $._type), $.pointer_type),
        ),
      ),

    struct_type: ($) =>
      seq(
        alias("struct", $.keyword),
        optional(field("parameters", $.parameter_list)),
        optional($.where_clause),
        repeat(alias($._struct_directives, $.compiler_directive)),
        "{",
        body($, choice($.binding_declaration, $.struct_field_declaration)),
        "}",
      ),

    _struct_directives: ($) =>
      choice(
        "#pack",
        "#union",
        seq("#size", $._expression),
        seq("#align", $._expression),
      ),

    struct_field_declaration: ($) =>
      seq(
        repeat($.tag),
        optional(alias("use", $.keyword)),
        $._ident_list,
        alias(":", $.operator),
        choice(
          field("type", $._type),
          seq(
            optional(field("type", $._type)),
            alias("=", $.operator),
            field("value", $._expression),
          ),
        ),
      ),

    union_type: ($) =>
      seq(
        alias("union", $.keyword),
        optional(field("parameters", $.parameter_list)),
        optional($.where_clause),
        "{",
        body($, choice($.binding_declaration, $.union_field_declaration)),
        "}",
      ),

    union_field_declaration: ($) =>
      seq(
        repeat($.tag),
        field("name", $.identifier),
        optional(seq("as", field("encoding", $.int_literal))),
        alias(":", $.operator),
        field("type", $._type),
      ),

    enum_type: ($) =>
      seq(
        alias("enum", $.keyword),
        repeat(alias($._enum_directives, $.compiler_directive)),
        optional(seq("(", field("backing_type", $.identifier), ")")),
        "{",
        body($, $.enum_value_declaration),
        "}",
      ),

    _enum_directives: ($) => "#flags",

    enum_value_declaration: ($) =>
      seq(
        field("name", $.identifier),
        optional(seq("::", field("value", $._expression))),
      ),

    _ident_list: ($) => list1($._comma, $.identifier),

    parameter_list: ($) =>
      prec.left(seq("(", commas($, field("parameter", $.parameter)), ")")),

    parameter: ($) =>
      prec.left(
        seq(
          field("is_used", optional(alias("use", $.keyword))),
          optional(field("baked", "$")),
          $._ident_list,
          ":",
          choice(
            field("type", $._type),
            seq(
              optional(field("type", $._type)),
              alias("=", $.operator),
              field("value", $._expression),
            ),
          ),
        ),
      ),

    _capture_clause: ($) =>
      seq(
        alias("use", $.keyword),
        optional(alias("#stack_alloc", $.compiler_directive)),
        field("captures", $.capture_list),
      ),

    capture_list: ($) =>
      seq(
        "(",
        commas($, seq(optional(alias("&", $.operator)), $.identifier)),
        ")",
      ),

    where_clause: ($) =>
      seq(
        optional($.automatic_semicolon),
        alias("where", $.keyword),
        list1($._comma, $._expression),
      ),

    _return_value: ($) =>
      seq(
        optional(seq(field("name", $.identifier), ":")),
        alias($._type, $.return_type),
      ),

    function_header: ($) =>
      prec.left(
        seq(
          $.parameter_list,
          optional($._capture_clause),
          optional(
            choice(
              "=>",
              seq(
                "->",
                choice(
                  alias("#auto", $.compiler_directive),
                  alias($._non_proc_type, $.return_type),
                  // `(i32, bool)` is a multi-value return. `(i32) -> bool`
                  // is a function type. The `->` after `)` decides which.
                  seq(
                    "(",
                    seq(
                      $._return_value,
                      repeat(seq(",", $._return_value)),
                      optional(","),
                    ),
                    ")",
                    optional(
                      seq("->", field("proc_return", alias($._type, $.return_type))),
                    ),
                  ),
                ),
              ),
            ),
          ),
          optional($.where_clause),
          repeat($.function_directive),
        ),
      ),

    function_directive: ($) =>
      choice(
        alias("#null", $.compiler_directive),
        seq(
          alias("#intrinsic", $.compiler_directive),
          optional($.string_literal),
        ),
        seq(
          alias("#foreign", $.compiler_directive),
          field("module_name", $._expression),
          field("import_name", $._expression),
        ),
        seq(
          alias("#deprecated", $.compiler_directive),
          field("deprecation_message", $._expression),
        ),
      ),

    function_definition: ($) =>
      prec(
        2,
        seq($.function_header, $._function_body),
      ),

    _quick_params: ($) =>
      choice(
        field("parameter", $.identifier),
        seq("(", optional($._ident_list), ")"),
      ),

    quick_function_expression: ($) =>
      prec.right(
        seq(
          $._quick_params,
          optional($._capture_clause),
          "=>",
          choice(
            field("body", $._expression),
            field("body", alias($._curly_block, $.block)),
            "---",
          ),
        ),
      ),

    macro_definition: ($) =>
      seq(
        alias("macro", $.keyword),
        field(
          "template",
          choice($.function_definition, $.quick_function_expression),
        ),
      ),

    _curly_block: ($) =>
      seq("{", body($, $._statement), "}"),

    // A block is `{ stmts }`, `do <statement>`, or `---`. That `do` is not
    // the expression `do { ... }`. Statement position tries this first.
    // `do <statement>` is a block. Its statement is not the full statement
    // list: that would put `switch` / `do { }` back under every block follow
    // set and blow the state limit. Calls, assignments, and jumps cover the
    // uses of this form.
    _do_statement: ($) =>
      choice(
        $.declaration,
        $.assignment,
        $.break_statement,
        $.continue_statement,
        $.fallthrough_statement,
        $.return_statement,
        $.use_statement,
        $.binding_declaration,
        $.block,
        prec.right(1, $._operator_expr),
      ),

    block: ($) =>
      prec(
        2,
        choice(
          alias($._curly_block, $.block),
          seq(alias("do", $.keyword), $._do_statement),
          "---",
        ),
      ),

    _function_body: ($) => alias($.block, $.function_body),

    _statement: ($) =>
      choice(
        $.block,
        $.declaration,
        $.assignment,
        $.if_statement,
        $.while_statement,
        $.for_statement,
        $.case_statement,
        $.break_statement,
        $.continue_statement,
        $.fallthrough_statement,
        $.return_statement,
        $.defer_statement,
        $.use_statement,
        $.binding_declaration,
        $.procedural_if_directive,
        $._expression,
      ),

    _lvalue_list: ($) => list1($._comma, $._factor),

    declaration: ($) =>
      prec.left(
        1,
        seq(
          optional(alias("use", $.keyword)),
          $._lvalue_list,
          choice(
            seq(":=", field("value", $._expression)),
            seq(
              ":",
              choice(
                field("type", $._type),
                seq(
                  optional(field("type", $._type)),
                  alias("=", $.operator),
                  field("value", $._expression),
                ),
              ),
            ),
          ),
        ),
      ),

    assignment: ($) =>
      prec.left(
        seq(
          field("lvalue", $._lvalue_list),
          choice(...assignment_operators.map((x) => alias(x, $.operator))),
          field("rvalue", list1($._comma, $._expression)),
        ),
      ),

    return_statement: ($) =>
      prec.left(
        seq(
          repeat1(alias("return", $.keyword)),
          optional(alias("#from_proc", $.compiler_directive)),
          optional($._expression_list),
        ),
      ),

    break_statement: ($) => prec.right(repeat1(alias("break", $.keyword))),
    continue_statement: ($) => prec.right(repeat1(alias("continue", $.keyword))),
    fallthrough_statement: ($) =>
      prec.right(repeat1(alias("fallthrough", $.keyword))),

    _optional_extract: ($) =>
      seq(
        alias("as", $.keyword),
        optional(alias("&", $.operator)),
        field("name", $.identifier),
      ),

    if_statement: ($) =>
      prec.right(
        seq(
          alias("if", $.keyword),
          optional(seq(field("initializer", $._statement), $._semi)),
          field("condition", $._expression),
          optional($._optional_extract),
          field("if_true", $.block),
          repeat(
            seq(
              alias("elseif", $.keyword),
              field("condition", $._expression),
              optional($._optional_extract),
              $.block,
            ),
          ),
          optional(
            seq(
              alias("else", $.keyword),
              field("if_false", $.block),
            ),
          ),
        ),
      ),

    while_statement: ($) =>
      prec.right(
        seq(
          alias("while", $.keyword),
          optional(seq(field("initializer", $._statement), $._semi)),
          optional(
            choice(
              alias("defer", $.keyword),
              alias("#bottom_test", $.compiler_directive),
            ),
          ),
          field("condition", $._expression),
          optional($._optional_extract),
          field("body", $.block),
          optional(
            seq(
              alias("else", $.keyword),
              field("else_body", $.block),
            ),
          ),
        ),
      ),

    for_binding: ($) =>
      seq(
        field("name", $.identifier),
        optional(seq(":", field("type", $._type))),
      ),

    for_statement: ($) =>
      prec.right(
        20,
        seq(
          alias("for", $.keyword),
          optional(alias("#no_close", $.compiler_directive)),
          optional(
            seq(
              optional(alias("&", $.punctuation)),
              field(
                "values",
                seq($.for_binding, repeat(seq(",", $.for_binding))),
              ),
              alias("in", $.keyword),
            ),
          ),
          field("iter", $._expression),
          field("body", $.block),
        ),
      ),
    switch_statement: ($) =>
      prec.right(
        seq(
          alias("switch", $.keyword),
          optional(seq(field("initializer", $._statement), $._semi)),
          field("value", $._expression),
          field("body", $.block),
        ),
      ),
    case_statement: ($) =>
      prec.right(
        seq(
          alias("case", $.keyword),
          list1(
            $._comma,
            seq(
              $._expression,
              optional(
                seq(alias("as", $.keyword), optional("&"), $.identifier),
              ),
            ),
          ),
          choice(
            field("expr", seq("=>", $._expression)),
            field("body", $.block),
          ),
        ),
      ),

    defer_statement: ($) =>
      prec.right(seq(alias("defer", $.keyword), $._statement)),

    _expression_list: ($) => prec.left(list1($._comma, $._expression)),

    // `if` wraps a finished operator expression. It is not another precedence
    // level inside `binary_expression`, which is what blew the state limit.
    // `switch` and `do` are whole expressions. They are not primaries inside
    // the precedence-20 factor, which would copy this statement grammar into
    // every operator state. A `switch` token only starts a switch expression.
    _expression: ($) => choice($.if_expression, $._expr),

    if_expression: ($) =>
      prec.right(
        2,
        seq(
          field("true_expr", $._expr),
          alias("if", $.keyword),
          field("condition", $._expression),
          alias("else", $.keyword),
          field("false_expr", $._expression),
        ),
      ),

    // `switch` / `do` are expressions, but not precedence-20 primaries. Seeing
    // `switch` only starts a switch expression; it is not in the closure of
    // every postfix state.
    _operator_expr: ($) => prec.right(1, choice($._factor, $.binary_expression)),

    _expr: ($) =>
      choice(
        $.switch_statement,
        $.do_expression,
        $.quick_function_expression,
        $._operator_expr,
      ),

    // Precedence keeps `(x, y)` a parameter list rather than two expressions.
    _factor_infix: ($) =>
      prec(
        20,
        choice(
          $.string_literal,
          $.bool_literal,
          $.int_literal,
          $.float_literal,
          $.char_literal,
          $.identifier,
          $.unary_selector,
          $.untyped_struct_literal,
          $.untyped_array_literal,
          $.sizeof_expression,
          $.alignof_expression,
          $.cast_expression,
          $._directive_expression,
          alias(seq("$", $.identifier), $.polymorphic_variable),
          seq("(", $._expression, ")"),
        ),
      ),

    _factor_prefix: ($) =>
      choice(
        ...["-", "!", "~", "~~", "*", "&"].map((x) => alias(x, $.operator)),
      ),

    _factor_suffix_no_call: ($) =>
      choice(
        alias("?", $.operator),
        alias(seq(".", $.identifier), $.selector),
        alias(
          seq("->", field("name", $.identifier), $.argument_list),
          $.method_call,
        ),
        alias(".*", $.operator),
        alias(seq("[", field("subscript", $._expression), "]"), $.subscript),
        alias(/!\{[^}]*\}/, $.proc_macro_body),
        $.untyped_struct_literal,
        $.untyped_array_literal,
      ),

    _factor_suffix: ($) =>
      choice(alias($.argument_list, $.proc_call), $._factor_suffix_no_call),

    _factor: ($) =>
      prec.right(
        2,
        seq(
          repeat(prec.right(12, $._factor_prefix)),
          prec(12, $._factor_infix),
          repeat(prec.right(12, $._factor_suffix)),
        ),
      ),

    _factor_no_call: ($) =>
      prec.right(
        2,
        seq(
          repeat(prec.right(12, $._factor_prefix)),
          prec(12, $._factor_infix),
          repeat(prec.right(12, $._factor_suffix_no_call)),
        ),
      ),

    _directive_expression: ($) =>
      prec.right(
        choice(
          alias("#file", $.compiler_directive),
          alias("#line", $.compiler_directive),
          alias("#column", $.compiler_directive),
          alias("#first", $.compiler_directive),
          alias("#this_package", $.compiler_directive),
          seq(alias("#export_name", $.compiler_directive), $._factor),
          seq(alias("#cstr", $.compiler_directive), $.string_literal),
          seq(alias("#file_contents", $.compiler_directive), $._expression),
          seq(alias("#defined", $.compiler_directive), "(", $._expression, ")"),
          seq(
            alias("#unquote", $.compiler_directive),
            field("code", $._expression),
            optional($.argument_list),
          ),
          seq(
            alias("#solidify", $.compiler_directive),
            field(
              "base",
              choice(
                $.function_definition,
                $.quick_function_expression,
                $._factor_no_call,
              ),
            ),
            choice(
              field("arguments", $.argument_list),
              seq(
                "{",
                commas($, seq($.identifier, "=", $._expression)),
                "}",
              ),
            ),
          ),
        ),
      ),

    sizeof_expression: ($) =>
      seq(alias("sizeof", $.keyword), field("type", $._type)),

    alignof_expression: ($) =>
      seq(alias("alignof", $.keyword), field("type", $._type)),

    cast_expression: ($) =>
      seq(
        alias("cast", $.keyword),
        "(",
        field("type", $._type),
        choice(
          seq($._comma, field("expr", $._expression), ")"),
          seq(")", field("expr", $._factor)),
        ),
      ),

    argument: ($) => seq(optional(seq($.identifier, "=")), $._expression),

    argument_list: ($) =>
      seq("(", commas($, $.argument), ")"),

    unary_selector: ($) => seq(".", $.identifier),

    code_block: ($) =>
      prec.left(
        30,
        seq(
          "[",
          commas($, $.identifier),
          "]",
          choice(
            seq(alias($._curly_block, $.block)),
            seq("(", $._expression, ")"),
          )
        ),
      ),

    untyped_struct_literal: ($) =>
      seq(
        ".{",
        optional(seq("..", $._expression, $._comma)),
        commas($, $.argument),
        "}",
      ),

    untyped_array_literal: ($) =>
      seq(".[", commas($, $._expression), "]"),

    do_expression: ($) =>
      seq(
        alias("do", $.keyword),
        optional(seq("->", field("type", $._type))),
        field("body", alias($._curly_block, $.block)),
      ),

    binary_expression: ($) => {
      const table = [
        [op_prec.control_flow, choice(...special_operators)],
        [op_prec.multiplicative, choice(...multiplicative_operators)],
        [op_prec.additive, choice(...additive_operators)],
        [op_prec.comparison, choice(...comparison_operators)],
        [op_prec.range, choice("..", "..=")],
        [op_prec.and, "&&"],
        [op_prec.or, "||"],
      ];
      return choice(
        ...table.map(([p, o]) =>
          prec.left(
            p,
            seq(
              field("left", $._expression),
              field("operator", alias(o, $.operator)),
              field("right", $._expression),
            ),
          ),
        ),
      );
    },

    // Useful helpers
    identifier: ($) => token(seq(letter, repeat(choice(letter, unicodeDigit)))),
    _identifier_list: ($) =>
      prec.right(seq($.identifier, repeat(seq(".", $.identifier)))),

    tag: ($) =>
      seq(
        choice("@", alias("#tag", $.compiler_directive)),
        $._expression,
      ),

    // Literals
    _true: ($) => "true",
    _false: ($) => "false",
    bool_literal: ($) => choice($._true, $._false),
    float_literal: ($) => token(floatLiteral),
    int_literal: ($) => token(intLiteral),

    string_literal: ($) =>
      choice(
        $.multi_line_string,
        seq(
          '"',
          repeat(
            choice(token.immediate(prec(1, /[^"\n\\]+/)), $.escape_sequence),
          ),
          '"',
        ),
      ),
    char_literal: ($) =>
      seq(
        "'",
        choice(token.immediate(prec(1, /[^'\n\\]+/)), $.escape_sequence),
        "'",
      ),

    escape_sequence: ($) =>
      token.immediate(
        seq(
          "\\",
          choice(
            /[^xuU]/,
            /\d{2,3}/,
            /x[0-9a-fA-F]{2}/,
            /u[0-9a-fA-F]{4}/,
            /U[0-9a-fA-F]{8}/,
          ),
        ),
      ),

    doc_comment: ($) => token(seq("///", /.*/)),
    comment: ($) =>
      token(
        choice(
          seq("//", /([^/\r\n].*)?/),
          seq("/*", /[^*]*\*+([^/*][^*]*\*+)*/, "/"),
        ),
      ),
  },
});
