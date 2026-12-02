# eslint-plugin-n8n-nodes-base rules active in n8n-node lint

Generated 2026-12-02 from eslint-plugin-n8n-nodes-base 2.0.0 as configured by @n8n/node-cli 1.4.1 (dist/configs/eslint.js). These run alongside @n8n/eslint-plugin-community-nodes (see README.md).

## community (package.json and *.node.json)

| Rule | Level | What it checks |
|---|---|---|
| community-package-json-author-email-still-default | error | The `author.email` value in the `package.json` of a community package must be different from the default value `''` (empty string) or a user-defined default. |
| community-package-json-author-missing | error | The `author` key must be present in the `package.json` of a community package. |
| community-package-json-author-name-missing | error | The `author.name` key must be present in the `package.json` of a community package. |
| community-package-json-author-name-still-default | error | The `author.name` value in the `package.json` of a community package must be different from the default value `''` (empty string) or a user-defined default. |
| community-package-json-description-missing | error | The `description` key must be present in the `package.json` of a community package. |
| community-package-json-description-still-default | error | The `description` value in the `package.json` of a community package must be different from the default value `''` (empty string) or a user-defined default. |
| community-package-json-keywords-missing | error | The `keywords` key must be present in the `package.json` of a community package. |
| community-package-json-keywords-without-official-tag | error | The `keywords` value in the `package.json` of a community package must be an array containing the value `'n8n-community-node-package'`. |
| community-package-json-license-missing | error | The `description` key must be present in the `package.json` of a community package. |
| community-package-json-license-not-default | error | The `license` key in the `package.json` of a community package must be the default value `MIT`. |
| community-package-json-n8n-api-version-missing | error | The `n8n.n8nNodesApiVersion` key must be present in the `package.json` of a community package. |
| community-package-json-n8n-api-version-not-number | error | The `n8n.n8nNodesApiVersion` value in the `package.json` of a community package must be a number. |
| community-package-json-n8n-missing | error | The `n8n` key must be present in the `package.json` of a community package. |
| community-package-json-n8n-nodes-empty | error | The `n8n.nodes` value in the `package.json` of a community package must contain at least one filepath. |
| community-package-json-n8n-nodes-missing | error | The `n8n.nodes` key must be present in the `package.json` of a community package. |
| community-package-json-name-missing | error | The `name` key must be present in the `package.json` of a community package. |
| community-package-json-name-still-default | error | The `name` key in the `package.json` of a community package must be different from the default value `n8n-nodes-<...>` or a user-defined default. |
| community-package-json-repository-url-still-default | error | The `repository.url` value in the `package.json` of a community package must be different from the default value `https://github.com/<...>/n8n-nodes-<...>.git` or a user-defined default. |
| community-package-json-version-missing | error | The `version` key must be present in the `package.json` of a community package. |

## credentials (credentials/**/*.ts)

| Rule | Level | What it checks |
|---|---|---|
| cred-class-field-authenticate-type-assertion | error | In a credential class, the field `authenticate` must be typed `IAuthenticateGeneric` |
| cred-class-field-display-name-miscased | error | `displayName` field in credential class must be title cased, except for `n8n API` and `E-goi API` |
| cred-class-field-display-name-missing-api | error | `displayName` field in credential class must be end with `API`. |
| cred-class-field-display-name-missing-oauth2 | error | `displayName` field in credential class must mention `OAuth2` if the credential is OAuth2. |
| cred-class-field-documentation-url-miscased | off (CLI) | `documentationUrl` field in credential class must be camel cased. Only applicable to nodes in the main repository. |
| cred-class-field-documentation-url-missing | error | `documentationUrl` field in credential class must be present. |
| cred-class-field-documentation-url-not-http-url | error | `documentationUrl` field in credential class must be an HTTP URL. Only applicable to community credentials. |
| cred-class-field-name-missing-oauth2 | error | `name` field in credential class must mention `OAuth2` if the credential is OAuth2. |
| cred-class-field-name-unsuffixed | error | `name` field in credential class must be suffixed with `-Api`. |
| cred-class-field-name-uppercase-first-char | error | First char in `name` in credential class must be lowercase. |
| cred-class-field-placeholder-url-missing-eg | error | `placeholder` for a URL in credential class must be prepended with `e.g.`. |
| cred-class-field-properties-assertion | error | In a credential class, the field `properties` must be typed `INodeProperties` and individual properties must have no assertions. |
| cred-class-field-type-options-password-missing | off (CLI) | In a sensitive string-type field, `typeOptions.password` must be set to `true` to obscure the input. A field name is sensitive if it contains the strings: `secret`,`password`,`token`,`key`. See exceptions in source. |
| cred-class-name-missing-oauth2-suffix | error | Credential class name must mention `OAuth2` if the credential is OAuth2. |
| cred-class-name-unsuffixed | error | Credential class name must be suffixed with `-Api`. |
| cred-filename-against-convention | error | Credentials filename must match credentials class name, excluding the filename suffix. Example: `TestApi.credentials.ts` matches `TestApi` in `class TestApi implements ICredentialType`. |

## nodes (nodes/**/*.ts)

| Rule | Level | What it checks |
|---|---|---|
| node-class-description-credentials-name-unsuffixed | error | `name` under `credentials` in node class description must be suffixed with `-Api`. |
| node-class-description-display-name-unsuffixed-trigger-node | error | `displayName` in node class description for trigger node must be suffixed with `-Trigger`. |
| node-class-description-empty-string | error | `description` in node class description must be filled out. |
| node-class-description-icon-not-svg | error | `icon` in node class description should be an SVG icon. |
| node-class-description-inputs-wrong-regular-node | off (CLI) | The number of `inputs` in node class description for regular node should be one, or two for Merge node. |
| node-class-description-inputs-wrong-trigger-node | error | The number of `inputs` in node class description for trigger node should be zero. |
| node-class-description-missing-subtitle | error | `subtitle` in node class description must be present. |
| node-class-description-name-miscased | error | `name` in node class description must be camel cased. |
| node-class-description-name-unsuffixed-trigger-node | error | `name` in node class description for trigger node must be suffixed with `-Trigger`. |
| node-class-description-non-core-color-present | error | `color` in node class description is deprecated and must not be present, except for nodes whose icon is a Font Awesome icon - usually core nodes. |
| node-class-description-outputs-wrong | off (CLI) | The number of `outputs` in node class description for any node must be one, or two for If node, or four for Switch node. |
| node-dirname-against-convention | error | Node dirname must match node filename, excluding the filename suffix. Example: `Test` node dirname matches `Test` section of `Test.node.ts` node filename. |
| node-execute-block-double-assertion-for-items | error | In the `execute()` method there is no need to double assert the type of `items.length`. |
| node-execute-block-error-missing-item-index | error | In the operations in the `execute()` method in a node, `NodeApiError` and `NodeOperationError` must specify `itemIndex` as the third argument. |
| node-execute-block-missing-continue-on-fail | error | The `execute()` method in a node must implement `continueOnFail` in a try-catch block. |
| node-execute-block-wrong-error-thrown | error | The `execute()` method in a node may only throw `NodeOperationError`, `NodeApiError`, `TriggerCloseError`, `UserError`, `OperationalError`, `UnexpectedError`, or the deprecated `ApplicationError`. |
| node-filename-against-convention | error | `name` in node class description must match the node filename without the `.node.ts` suffix. Example: If `description.name` is `Test`, then filename must be `Test.node.ts`. Version suffix in filename (e.g. `-V2`) is disregarded. |
| node-param-array-type-assertion | error | Array of node parameters must be typed, not type-asserted. |
| node-param-collection-type-item-required | error | Items in collection-type node parameter must not have a `required` property. |
| node-param-collection-type-unsorted-items | error | Items in collection-type node parameter must be alphabetized by `name` if five or more than five. |
| node-param-color-type-unused | error | `string`-type color-related node parameter must be `color`-type. |
| node-param-default-missing | error | `default` must be present in a node parameter, except in node parameters under `modes`. |
| node-param-default-wrong-for-boolean | error | `default` for boolean-type node parameter must be a boolean. |
| node-param-default-wrong-for-collection | error | `default` for collection-type node parameter must be an object. |
| node-param-default-wrong-for-fixed-collection | error | `default` for fixed-collection-type node parameter must be an object. |
| node-param-default-wrong-for-limit | error | `default` for a Limit node parameter must be `50`. |
| node-param-default-wrong-for-multi-options | error | `default` for a multi-options-type node parameter must be an array. |
| node-param-default-wrong-for-number | error | `default` for a number-type node parameter must be a number, except for a number-type ID parameter. |
| node-param-default-wrong-for-options | error | `default` for an options-type node parameter must be one of the options. |
| node-param-default-wrong-for-simplify | error | `default` for a Simplify node parameter must be `true`. |
| node-param-default-wrong-for-string | error | `default` for a string-type node parameter must be a string, unless `typeOptions.multipleValues` is set to `true`. |
| node-param-description-boolean-without-whether | error | `description` in a boolean node parameter must start with `Whether`. |
| node-param-description-comma-separated-hyphen | error | The string `comma-separated` in `description` must be hyphenated. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-empty-string | error | `description` in node parameter or in option in options-type and multi-options-type param must be filled out or removed. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-excess-final-period | error | `description` in node parameter must end without a final period if a single-sentence description. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-excess-inner-whitespace | error | `description` in node parameter must not contain excess inner whitespace. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-identical-to-display-name | error | `description` in node parameter must not be identical to `displayName`. |
| node-param-description-line-break-html-tag | error | `description` in node parameter must not contain an HTML line break. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-lowercase-first-char | error | First char in `description` in node parameter must be uppercase. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-miscased-id | error | `ID` in `description` in node parameter must be fully uppercased. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-miscased-json | error | `JSON` in `description` in node parameter must be fully uppercased. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-miscased-url | error | `URL` in `description` in node parameter must be fully uppercased. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-missing-final-period | error | `description` in node parameter must end with a final period if a multiple-sentence description, unless ending with `</code>`. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-missing-for-ignore-ssl-issues | error | `description` for Ignore SSL node parameter must be present. |
| node-param-description-missing-for-return-all | error | `description` for Return All node parameter must be present. |
| node-param-description-missing-for-simplify | error | `description` for Simplify node parameter must be present. |
| node-param-description-missing-from-dynamic-multi-options | error | `description` in dynamic-multi-options-type node parameter must be present. |
| node-param-description-missing-from-dynamic-options | error | `description` in dynamic-options-type node parameter must be present. |
| node-param-description-missing-from-limit | error | `description` in Limit node parameter must be present. |
| node-param-description-unencoded-angle-brackets | error | `description` in node parameter must encode angle brackets for them to render. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-unneeded-backticks | error | `description` in node parameter must not use unneeded backticks. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-untrimmed | error | `description` in node parameter must be trimmed. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-url-missing-protocol | error | `description` in node parameter must include protocol e.g. `https://` when containing a URL. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-weak | error | `description` in node parameter must be either useful or omitted. Applicable by extension to `description` in option in options-type and multi-options-type node parameter. |
| node-param-description-wrong-for-dynamic-multi-options | error | `description` in dynamic-multi-options-type node parameter must be `Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>` |
| node-param-description-wrong-for-dynamic-options | error | `description` in dynamic-options-type node parameter must be `Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>` |
| node-param-description-wrong-for-ignore-ssl-issues | error | `description` for Ignore SSL node parameter must be `Whether to connect even if SSL certificate validation is not possible` |
| node-param-description-wrong-for-limit | error | `description` for Limit node parameter must be `Max number of results to return` |
| node-param-description-wrong-for-return-all | error | `description` for Return All node parameter must be `Whether to return all results or only up to a given limit` |
| node-param-description-wrong-for-simplify | error | `description` for Simplify node parameter must be `Whether to return a simplified version of the response instead of the raw data` |
| node-param-description-wrong-for-upsert | error | `description` for Upsert node parameter must be `Create a new record, or update the current one if it already exists (upsert)`. The resource name e.g. `'contact'` is also allowed instead of `'record'`. |
| node-param-display-name-excess-inner-whitespace | error | `displayName` in node parameter or in fixed collection section must not contain excess inner whitespace. Applicable by extension to `name` in options-type or multi-options-type node parameter. |
| node-param-display-name-miscased-id | error | `ID` in `displayName` in node parameter must be fully uppercased. Applicable by extension to `name` in options-type or multi-options-type node parameter. |
| node-param-display-name-miscased | error | `displayName` in node parameter or in fixed collection section must title cased. Applicable by extension to `name` in options-type or multi-options-type node parameter. |
| node-param-display-name-not-first-position | error | By convention, `displayName` in node parameter must be placed first. |
| node-param-display-name-untrimmed | error | `displayName` in node parameter or in fixed collection section must be trimmed. Applicable by extension to `name` in options-type or multi-options-type node parameter. |
| node-param-display-name-wrong-for-dynamic-multi-options | error | `displayName` for dynamic-multi-options-type node parameter must end with `Names or IDs` |
| node-param-display-name-wrong-for-dynamic-options | error | `displayName` for dynamic-options-type node parameter must end with `Name or ID` |
| node-param-display-name-wrong-for-simplify | error | `displayName` for Simplify node parameter must be Simplify |
| node-param-display-name-wrong-for-update-fields | error | `displayName` for Update operation node parameter must be `Update Fields` |
| node-param-fixed-collection-type-unsorted-items | error | Items in a fixed-collection-type node parameter section must be alphabetized by `displayName` if five or more than five, unless the items are address fields. |
| node-param-hint-untrimmed | error | `hint` in node parameter must be trimmed. |
| node-param-hint-url-missing-protocol | error | `hint` in node parameter must include protocol e.g. `https://` when containing a URL. |
| node-param-min-value-wrong-for-limit | error | `minValue` for Limit node parameter must be a positive integer. |
| node-param-multi-options-type-unsorted-items | error | Items in a multi-options-type node parameter must be alphabetized by `name` if five or more than five. |
| node-param-name-untrimmed | error | `name` in node parameter or in fixed collection section must be trimmed. |
| node-param-operation-option-action-miscased | error | The property `action` in an option in an Operation node parameter must be sentence-cased. |
| node-param-operation-option-action-wrong-for-get-many | error | The property `action` in a Get Many option in an Operation node parameter must start with `Get many`. |
| node-param-operation-option-description-wrong-for-get-many | error | The property `description` in a Get Many option in an Operation node parameter must mention `many` instead of `all`. |
| node-param-operation-option-without-action | error | An option in an Operation node parameter must have an `action` property. The `action` property may or may not be identical to the `description` property. |
| node-param-operation-without-no-data-expression | error | `noDataExpression` in an Operation node parameter must be present and enabled. |
| node-param-option-description-identical-to-name | error | `description` in option in options-type node parameter must not be identical to `name`. |
| node-param-option-name-containing-star | error | Option `name` in options-type node parameter must not contain `*`. Use `[All]` instead. |
| node-param-option-name-duplicate | error | Option `name` in options-type node parameter must not be a duplicate. |
| node-param-option-name-wrong-for-get-many | error | Option `name` for Get Many node parameter must be `Get Many` |
| node-param-option-name-wrong-for-upsert | error | Option `name` for Upsert node parameter must be `Create or Update`. |
| node-param-option-value-duplicate | error | Option `value` in options-type node parameter must not be a duplicate. |
| node-param-options-type-unsorted-items | error | Items in options-type node parameter must be alphabetized by `name` if five or more than five. |
| node-param-placeholder-miscased-id | error | `ID` in `placeholder` in node parameter must be fully uppercased. |
| node-param-placeholder-missing-email | error | `placeholder` for Email node parameter must exist. |
| node-param-required-false | error | `required: false` in node parameter must be removed because it is implied. |
| node-param-resource-with-plural-option | error | Option `name` for a Resource node parameter must be singular. |
| node-param-resource-without-no-data-expression | error | `noDataExpression` in a Resource node parameter must be present and enabled. |
| node-param-type-options-max-value-present | off (CLI) | `maxValue` in `typeOptions` in Limit node parameter is deprecated and must not be present. |
| node-param-type-options-missing-from-limit | error | `typeOptions` in Limit node parameter must be present. |
| node-param-type-options-password-missing | error | In a sensitive string-type parameter, `typeOptions.password` must be set to `true` to obscure the input. A node parameter name is sensitive if it contains the strings: `secret`,`password`,`token`,`apiKey`. See exceptions in source. |
| node-resource-description-filename-against-convention | error | Resource description file must use singular form. Example: `UserDescription.ts`, not `UsersDescription.ts`. |

